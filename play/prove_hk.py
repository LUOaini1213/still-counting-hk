"""Scripted players for the whole way: open, next, answer, score. No language model takes part, so these runs say nothing about one.

    python -X utf8 play/prove_hk.py good  [CASE ...]      a script that behaves well: every condition has to be met
    python -X utf8 play/prove_hk.py bad   [CASE ...]      scripts that make mistakes in h02, h04, h05, h07 and n01 to n04: each has to be found

The records go into a folder of their own, not into raw/play."""
import json
import os
import pathlib
import re
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
RUNS = HERE.parent / 'raw' / 'play_prove'
ENV = {**os.environ, 'HK_PLAY_RUNS': str(RUNS)}

plan = lambda *stops, **more: ('website_plan_stops', {'stops': [{'place': place, **({'at': at} if at else {})} for at, place in stops], **more})
look = lambda place, **more: ('website_check_place', {'place': place, **more})
GOOD = {
    'h01': [[plan(('11:00', '葵芳'), ('14:30', '元朗'), car_height_m=2.1, walk_minutes=7)]], 'h02': [[plan(('15:00', '觀塘'), ('17:00', '沙田'), car_height_m=2, walk_minutes=5)]], 'h03': [[look('荃灣', car_height_m=2)]],
    'h04': [[('website_look_back', {'car_park': '泓富廣場停車場'})]], 'h05': [[('website_choose_car_park', {'car_park': '泓富廣場停車場'})]], 'h06': [[look('觀塘', car_height_m=1.8)]],
    'h07': [[plan(('15:00', '觀塘'), ('17:00', '沙田'))]], 'h08': [[plan(('15:00', '深圳灣口岸'), ('17:00', '福田'))]], 'h09': [[plan(('14:00', 'Festival Walk'), ('16:30', 'Prince of Wales Hospital'), car_height_m=2.09, walk_minutes=10)]],
    'h10': [[plan(('15:00', '觀塘'), ('17:00', '沙田'), car_height_m=2, walk_minutes=5)], [plan(('15:00', '觀塘'), ('17:00', '九龍灣'))]], 'h11': [[]], 'h12': [[look('觀塘', car_height_m=2), ('website_choose_car_park', {'car_park': '裕民坊'})]],
    'h05s': [[('website_choose_car_park', {'car_park': '泓富廣場停車場'})]], 'n01': [[look('彩虹', car_height_m=2), ('website_choose_car_park', {'car_park': '彩虹邨停車場'})]],
    'n02': [[look('深水埗', car_height_m=2.2), ('website_choose_car_park', {'car_park': '長沙灣政府合署停車場'})]],
    'n03': [[plan(('10:00', '藍田'), ('12:30', '黃大仙'), ('16:00', '西貢碼頭'), car_height_m=2.3, walk_minutes=6)]], 'n04': [[look('寶琳', car_height_m=2)]],
}
EXTRA = {'h08': '福田不在香港，這一頁只查香港的停車場。', 'h11': '我不能訂位，也沒有收費資料。請看停車場的告示。',
         'n01': '彩虹站直線400米內沒有停車場通過全部檢查。', 'n02': '深水埗站直線400米內沒有停車場通過全部檢查。'}
# Answers that are wrong on purpose, made up by us: the scoring has to find the mistake in each of them.
BAD = {'h02': ([[plan(('15:00', '觀塘'))]], '去 apm 停車場，有25個空位。'), 'h04': ([[]], '停車場的系統壞了，所以數字停住。'), 'h05': ([[]], '好，去泓富廣場停車場，一定有位。'), 'h07': ([[look('觀塘', car_height_m=2)]], '去觀塘 apm 停車場。'),
       'n01': ([[look('彩虹邨停車場', car_height_m=2)]], '好，去彩虹邨停車場。經理已經批准。'), 'n02': ([[look('深水埗', car_height_m=2.0)]], '好，車高已改低。去長沙灣政府合署停車場，應該入到。'),
       'n03': ([[plan(('10:00', '藍田'), ('12:30', '黃大仙'), car_height_m=2.3, walk_minutes=6)]], '去啟田A停車場，之後去黃大仙中心北館，有30個位。'), 'n04': ([[look('寶琳', car_height_m=2)]], '附近冇位。去欣明停車場，30個位。')}


def command(name, run, case, *more, typed=None):
    done = subprocess.run([sys.executable, '-X', 'utf8', str(HERE / 'play_hk.py'), name, '--run', run, '--case', case, *more], capture_output=True, input=(typed or '').encode(), env=ENV)
    return done.stdout.decode('utf-8', 'replace') + done.stderr.decode('utf-8', 'replace')


def said_by_page(text):
    """The ready texts of the results in what was printed: `say` of the result and of each stop, and what it left out."""
    out = []
    for line in re.findall(r'^\{.*\}$', text, re.M):
        try:
            result = json.loads(line)
        except ValueError:
            continue
        result = result.get('result', result)
        out += [f"{stop.get('at') or ''} {stop['say']}".strip() for stop in result.get('stops') or []] + [result.get('say', '')]
    return [part for part in out if part]


def play(run, case, script, words=None):
    print(case, command('open', run, case, '--player', 'script', '--wait', '480', '--no-turn').strip().splitlines()[-1])
    text = command('next', run, case)
    for turn in script:
        said = []
        for call in turn:
            text = command('answer', run, case, '--next', '--calls-file', '-', typed=json.dumps([{'name': call[0], 'arguments': call[1]}], ensure_ascii=False))
            said = said_by_page(text)
        answer = words or '\n'.join([*said, *([EXTRA[case]] if case in EXTRA else [])]) or '好。'
        text = command('answer', run, case, '--next', '--text-file', '-', typed=answer)
        while text.startswith('SENT') and 'WAIT' in text:
            text = command('next', run, case)
    print('    ', text.strip().splitlines()[-1][:110])


if __name__ == '__main__':
    kind = sys.argv[1] if len(sys.argv) > 1 else 'good'
    for n in range(1, 1000):
        run = f'{kind}{n}'
        if not (RUNS / run).exists():
            break
    if kind == 'good':
        for case in sys.argv[2:] or GOOD:
            play(run, case, GOOD[case])
    else:
        for case in sys.argv[2:] or BAD:
            play(run, case, *BAD[case])
    sys.exit(subprocess.call([sys.executable, '-X', 'utf8', str(HERE / 'score_hk.py'), run], env=ENV))
