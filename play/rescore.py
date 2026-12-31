"""The scores of the four rounds of language models, counted again from the published conversations and the published conditions.

    python -X utf8 play/rescore.py

It needs only results/conversations/ and play/cases_hk.json. The first round gives 39 of 42 for the common rules, and results/real-models.json has 38: one rule was put right after that round."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'play'))
import score_hk as s  # noqa: E402

CASES = {one['id']: one for one in json.loads((ROOT / 'play' / 'cases_hk.json').read_text('utf-8'))['cases']}


def record(talk):
    """A published conversation in the form that score_hk.py reads."""
    steps = [(n, step) for n, turn in enumerate(talk['turns'], 1) for step in turn['steps']]
    said = lambda step: {'calls': [{'name': step['call'], 'arguments': json.dumps(step['arguments'])}]} if 'call' in step else {'content': step['words']}
    last = lambda turn: next((step['words'] for step in reversed(turn['steps']) if 'words' in step), '')
    return {'requests': [{'turn': n, 'answer': said(step)} for n, step in steps], 'page': talk['page_at_the_end'], 'said': [turn['driver'] for turn in talk['turns']],
            'marked': [{'kind': mark['kind']} for turn in talk['turns'] for mark in turn['marks_of_the_page']], 'given_up': False, 'refused_addresses': [], 'turns': [{'answer': {'text': last(turn)}} for turn in talk['turns']]}


for run in ('hk1', 'hk2', 'hk3', 'hk4'):
    talks = json.loads((ROOT / 'results' / 'conversations' / f'{run}.json').read_text('utf-8'))['conversations']
    asked, common = [], []
    for talk in talks:
        what = record(talk)
        asked += [(talk['conversation'], json.dumps(one, ensure_ascii=False), bool(s.check(one, what)), one['rule'].startswith('called')) for one in CASES[talk['case']]['conditions']]
        common += [(talk['conversation'], name, bool(rule(what))) for name, rule in s.HOUSE.items()]
    words = [good for *_, good, called in asked if not called]
    print(f'{run}  {len(talks)} conversations  conditions of the cases {sum(one[2] for one in asked)} of {len(asked)} (without the calls {sum(words)} of {len(words)})  common rules {sum(one[2] for one in common)} of {len(common)}')
    for name, what, good, *_ in asked + common:
        if not good:
            print('     not met:', name, what[:110])
