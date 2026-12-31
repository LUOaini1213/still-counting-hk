"""Let an agent play the AI model behind the chat of the Hong Kong page. It is used like the model bridge of the Singapore version, and it is that bridge,
unchanged (build/tools/model_bridge/bridge.py), except that `open` starts the Hong Kong page and that `answer` sends back tool calls that came as words.

    python -X utf8 play/play_hk.py open   --run RUN --case CASE [--player NAME] [--wait SECONDS]
    python -X utf8 play/play_hk.py next   --run RUN --case CASE
    python -X utf8 play/play_hk.py answer --run RUN --case CASE --next --text-file - | --calls-file -
    python -X utf8 play/play_hk.py list   --run RUN
    python -X utf8 play/play_hk.py show   --run RUN --case CASE
    python -X utf8 play/score_hk.py RUN                          the table of the conditions

The cases stand in play/cases_hk.json. A case can be played again under a name with a dot: h01.1, h01.2. The records lie in raw/play/RUN/CASE/ (not in git).
play/how_to_play.txt is the text for an agent that plays one conversation."""
import json
import os
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
os.environ['MODEL_BRIDGE_RUNS'] = os.environ.get('HK_PLAY_RUNS') or str(ROOT / 'raw' / 'play')
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT.parent / 'build' / 'tools' / 'model_bridge'))
import bridge  # noqa: E402
from common import TURN, alive, free_mb, now_text, place, read_json, write_json  # noqa: E402
from visit_hk import cases  # noqa: E402


def open_(options):
    """As in the bridge, with the visit of the Hong Kong page."""
    if options.case.split('.')[0] not in cases():
        sys.exit(f"There is no case {options.case}. Cases: {', '.join(cases())}")
    folder = place(options.run, options.case)
    state = read_json(folder / 'state.json')
    if state and state['phase'] in ('starting', 'talking') and alive(state['pid']):
        print('OPEN. This conversation is running already. Read the request with: next')
        return 0
    if state and state['phase'] == 'over':
        print('This conversation is over. For another one use another name, for example', options.case.split('.')[0] + '.2')
        return 1
    if not options.no_turn:
        end = time.time() + options.wait
        while bridge.open_now() >= bridge.MOST_OPEN or free_mb() < bridge.ROOM_MB:
            if time.time() > end:
                print('BUSY. This computer has other work at the moment. Run the same command again.')
                return 0
            time.sleep(2)
        again = [sys.executable, '-X', 'utf8', __file__, 'open', '--no-turn', '--run', options.run, '--case', options.case, '--idle', str(options.idle), *(['--player', options.player] if options.player else [])]
        code = subprocess.call([sys.executable, '-X', 'utf8', str(TURN), '--need', '700', '--wait', str(max(5, int(end - time.time()))), '--', *again])
        if code == bridge.BUSY:
            print('BUSY. This computer has other work at the moment. Run the same command again.')
            return 0
        return code
    if state:
        folder.rename(folder.with_name(f'{options.case}~{int(time.time())}'))
    write_json(folder / 'state.json', {'phase': 'starting', 'pid': 0, 'at': now_text(), 'player': options.player})
    began = time.time()
    with open(folder / 'visit.log', 'w', encoding='utf-8') as log:
        process = bridge.start_alone([sys.executable, '-X', 'utf8', str(HERE / 'visit_hk.py'), options.run, options.case, str(options.idle)], log)
    while time.time() - began < 110:
        state = read_json(folder / 'state.json')
        if state['phase'] in ('talking', 'over'):
            print(f'OPEN after {time.time() - began:.0f} s. Now read the first request with: next')
            return 0
        if state['phase'] == 'failed' or process.poll() is not None:
            break
        time.sleep(0.1)
    print('The conversation did not start.', state.get('problem', ''), 'The log:', folder / 'visit.log')
    return 1


def are_calls(text):
    """True for the two forms in which how_to_play.txt lets a player write tool calls. They are forms of this game: a provider has a field for calls."""
    try:
        given = json.loads(text)
    except ValueError:
        return False
    is_call = lambda one: isinstance(one, dict) and 'name' in one and 'arguments' in one
    return isinstance(given, dict) and 'calls' in given or isinstance(given, list) and bool(given) and all(map(is_call, given))


def answer(options, send=bridge.answer):
    """As in the bridge, but tool calls that a player gives as words are not sent: in run hk3 the driver of h05 got the JSON to read, and nothing was
    checked. The bridge says NOT SENT and writes the slip into slips.json, so it stays visible, and the player can send the calls again."""
    if options.text_file and not options.calls_file:
        read = bridge.read_given

        def words(name):
            text = read(name)
            if are_calls(text):
                raise ValueError('these are tool calls, and --text-file sends words to the driver. Send the same text with --calls-file')
            return text

        bridge.read_given = words
    return send(options)


bridge.open_, bridge.answer = open_, answer
if __name__ == '__main__':
    bridge.main()
