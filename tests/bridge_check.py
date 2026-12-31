"""python -X utf8 tests/bridge_check.py   The one shared read, asked as another website would ask it: another site's page loads the action bridge in a
hidden frame with the runtime's own transport, and calls check_place_nearby there. No server, no internet, no AI model."""
import json

from site_browser import HOME, leave, open_site

OTHER = 'http://127.0.0.1:8104/'
SCRIPT = """
import { fetchManifest } from 'http://127.0.0.1:8104/runtime/remote.js';
import { registerRemoteActions } from 'http://127.0.0.1:8104/runtime/action-transport.js';
import { ActionRegistry } from 'http://127.0.0.1:8104/runtime/actions.js';
const registry = new ActionRegistry();
const scope = { base: 'BASE', network: 'still_counting_hk' };
try {
  const { manifest } = await fetchManifest('BASE');
  await registerRemoteActions(registry, scope, manifest);
  const names = registry.catalog(scope).map(({ name, effect }) => `${name} ${effect}`);
  const plan = registry.prepare({ kind: 'action', action: registry.catalog(scope)[0].ref, arguments: { place: 'Kwun Tong', car_height_m: 2 } });
  const [receipt] = await registry.execute(plan, async () => true, 'test');
  document.title = JSON.stringify({ names, result: receipt.result });
} catch (problem) { document.title = JSON.stringify({ problem: String(problem) }); }
""".replace('BASE', HOME.rstrip('/'))


def other_site(route):
    path = route.request.url.removeprefix(OTHER)
    if path == '':
        return route.fulfill(status=200, body='<!doctype html><script type="module" src="ask.js"></script>', headers={'Content-Type': 'text/html'})
    if path == 'ask.js':
        return route.fulfill(status=200, body=SCRIPT, headers={'Content-Type': 'text/javascript'})
    from site_browser import SITE
    file = SITE / path
    return route.fulfill(status=200 if file.is_file() else 404, body=file.read_bytes() if file.is_file() else b'', headers={'Content-Type': 'text/javascript'})


with open_site(800, 600, wait=False, extra={OTHER + '**': other_site}) as (page, log):
    page.goto(OTHER)
    page.wait_for_function("document.title.startsWith('{')", timeout=40_000)
    got = json.loads(page.title())
    good = got.get('names') == ['check_place_nearby read'] and got['result']['go']['name'] == 'apm Car Park' and got['result']['live'] is True
    print('ok      another website asks and gets the same check' if good else f'NOT OK  {got} {log}', HOME)
    if good:
        print('       ', got['result']['say'])
leave(0 if good else 1)
