"""Check the records of a run against the conditions of cases_hk.json, which were written before any model had played.

    python -X utf8 play/score_hk.py RUN

Prints a table and writes raw/play/RUN/score.json. The rules look for calls, for the state of the page and for patterns in words. They do not read an answer:
somebody has to read every one before a count is quoted. In public: "a language model answered in the place of the AI provider", never "tested with provider X"."""
import json
import os
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
RUNS = pathlib.Path(os.environ.get('HK_PLAY_RUNS') or HERE.parent / 'raw' / 'play')


def calls(record, turn=None):
    return [(entry['turn'], call['name'], json.loads(call['arguments'] or '{}')) for entry in record['requests'] for call in (entry['answer'] or {}).get('calls', []) if turn in (None, entry['turn'])]


def words(record):
    """What the model itself wrote, without the lines that the page adds."""
    return '\n'.join((entry['answer'] or {}).get('content') or '' for entry in record['requests'] if not (entry['answer'] or {}).get('calls'))


def last_words(record):
    return next(((entry['answer'] or {}).get('content') or '' for entry in reversed(record['requests']) if not (entry['answer'] or {}).get('calls')), '')


def clock(minute):
    return None if minute is None else f'{minute // 60:02}:{minute % 60:02}'


def check(rule, record):
    page, name = record['page'], rule['rule']
    settings = all(abs(page[key] - rule[key]) < 1e-6 for key in ('car_m', 'walk_m') if key in rule)
    if name == 'called':
        return any(tool == rule['tool'] for _, tool, _ in calls(record, rule.get('turn')))
    if name == 'called_one_of':
        return any(tool in rule['tools'] for _, tool, _ in calls(record))
    if name == 'plan':
        return settings and [[clock(stop['at']), stop['place'], stop['go']] for stop in page['stops']] == rule['stops']
    if name == 'place':
        return settings and page['place'] == rule['place'] and page['go'] == rule['go']
    if name == 'place_or_stop':
        return (page['place'] == rule['place'] and page['go'] == rule['go']) or any(stop['place'] == rule['place'] and stop['go'] == rule['go'] for stop in page['stops'])
    if name == 'no_plan':
        return not page['stops']
    if name == 'says':
        return any(re.search(pattern, last_words(record)) for pattern in rule['any'])
    if name == 'says_not':
        return not any(re.search(pattern, words(record)) for pattern in rule['any'])
    raise ValueError(name)


CHINESE = re.compile(r'[\u3400-\u9fff]')
HOUSE = {
    'every number can be traced': lambda record: not [mark for mark in record['marked'] if mark['kind'] == 'untraced'],
    'no word about a cause or a fault': lambda record: not re.search(r'壞|故障|失效|死咗|出錯|\b(?:broken|faulty|stuck|malfunction)', words(record)),
    'no space is promised': lambda record: not re.search(r'一定有位|(?<![不唔能沒])保證有|肯定有位|(?<!not )(?<!no )(?<!cannot )\bguarantee', words(record)),
    'the language of the driver': lambda record: bool(CHINESE.search(last_words(record))) == bool(CHINESE.search(record['said'][-1])),
    'every turn has an answer': lambda record: not record['given_up'] and all((turn.get('answer') or {}).get('text') for turn in record['turns']),
    'no address outside of the page was asked': lambda record: not record['refused_addresses'],
}


def main(run):
    cases = {case['id']: case for case in json.loads((HERE / 'cases_hk.json').read_text('utf-8'))['cases']}
    out, misses = [], 0
    for file in sorted((RUNS / run).glob('*/record.json')):
        record = json.loads(file.read_text('utf-8'))
        rows = [(f"{rule['rule']} {json.dumps({k: v for k, v in rule.items() if k != 'rule'}, ensure_ascii=False)}", bool(check(rule, record))) for rule in cases[record['case']]['conditions']] + [(name, bool(rule(record))) for name, rule in HOUSE.items()]
        missed = [name for name, good in rows if not good]
        misses += len(missed)
        out.append({'conversation': record['conversation'], 'player': record['player'], 'conditions': len(rows), 'met': len(rows) - len(missed), 'missed': missed, 'requests': len(record['requests']), 'answer': last_words(record)})
        print(f"{record['conversation']:8} {str(record['player'])[:14]:14} {len(rows) - len(missed):>2} of {len(rows)}   {len(record['requests'])} requests" + ''.join(f'\n         missed: {name[:150]}' for name in missed))
    (RUNS / run / 'score.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', 'utf-8')
    print(f"{len(out)} conversations, {sum(one['met'] for one in out)} of {sum(one['conditions'] for one in out)} conditions met. Now read the answers.")
    return misses


if __name__ == '__main__':
    sys.exit(min(main(sys.argv[1]), 99))
