"""Serves site/ at http://127.0.0.1:8103/still-counting-hk/ , the same folder as at the public address (src/address.py). Only this computer can reach it.

    python -X utf8 tests/serve.py [PORT]"""
import functools
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / 'site'
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'src'))
from address import PATH  # noqa: E402


class Under(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.hocon': 'text/plain', '.json': 'application/json'}

    def translate_path(self, path):
        clean = path.split('?')[0].split('#')[0]
        # Everything outside of this folder belongs to other sites of the same host and is not here.
        return super().translate_path('/' + clean.removeprefix(PATH) if clean.startswith(PATH) else '/not-here')

    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *_):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8103
    print(f'http://127.0.0.1:{port}{PATH}', flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Under, directory=str(SITE))).serve_forever()
