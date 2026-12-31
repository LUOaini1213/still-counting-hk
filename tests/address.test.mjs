// The public address: at one place, and the same everywhere. Every file that a page or the agent names is there. No address of a site that is not ours to promise.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { captionsOf } from '../site/js/film.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SITE = path.join(ROOT, 'site');
const read = (...name) => readFileSync(path.join(ROOT, ...name), 'utf8');
const PAGE = read('src', 'address.py').match(/^PAGE = '(.+)'$/m)[1];
const PAGES = ['index.html', 'film.html', 'talk.html', 'bridge/action-bridge.html'];

test('the picture for links has the address of src/address.py, and is there', () => {
  for (const name of ['index.html', 'film.html', 'talk.html']) {
    const picture = read('site', name).match(/og:image" content="([^"]+)"/)[1];
    assert.ok(picture.startsWith(`${PAGE}img/`), picture);
    assert.ok(existsSync(path.join(SITE, picture.slice(PAGE.length))), picture);
  }
});

test('every other address on a page is relative, so the page works in any folder, and its file is there', () => {
  for (const name of PAGES) {
    for (const [, link] of read('site', name).matchAll(/\b(?:href|src|poster)="([^"#]+)"/g)) {
      assert.doesNotMatch(link, /^(?:\/|[a-z]+:)/i, `${name}: ${link}`);
      if (link.startsWith('film/')) continue; // the film comes on the day it is made: src/publish_hk.py asks for it
      const file = path.join(SITE, path.dirname(name), link.split('?')[0]);
      assert.ok(existsSync(statSync(file).isDirectory() ? path.join(file, 'index.html') : file), `${name}: ${link}`);
    }
  }
});

test('the agent files are found from the folder of the page', () => {
  const manifest = JSON.parse(read('site', 'agent-manifest.json'));
  for (const link of [...manifest.networks.map(({ hocon }) => hocon), manifest.actions.module, manifest.actions.bridge]) {
    assert.ok(link.startsWith('./') && existsSync(path.join(SITE, link)), link);
  }
  assert.ok(existsSync(path.join(SITE, '.well-known', 'nsdeploy.json')));
  assert.ok(existsSync(path.join(SITE, '.nojekyll')), 'without it GitHub Pages leaves .well-known out');
});

test('nothing links to the pages of the Singapore version: they are not ours to promise here', () => {
  const files = (folder) => readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return statSync(file).isDirectory() ? (['runtime', '__pycache__'].includes(name) ? [] : files(file)) : /\.(?:js|mjs|html|css|hocon|json|py|md|txt)$/.test(name) ? [file] : [];
  });
  for (const file of [path.join(ROOT, 'README.md'), ...['site', 'src', 'play', 'tests', 'review', 'results'].flatMap((name) => files(path.join(ROOT, name)))]) {
    if (file !== fileURLToPath(import.meta.url)) assert.doesNotMatch(readFileSync(file, 'utf8'), /still-counting-parking|meal-round-demo|still-counting\.github/, path.relative(ROOT, file));
  }
});

test('the captions of the film as text', () => {
  assert.deepEqual(captionsOf('\ufeff1\r\n00:00:00,840 --> 00:00:05,434\r\n一\r\n二\r\n\r\n2\r\n00:01:05,501 --> 00:01:09,033\r\n問：\r\n答\r\n'), [{ at: 0, text: '一\u3000二' }, { at: 65, text: '問：答' }]);
  assert.deepEqual(captionsOf(''), []);
});
