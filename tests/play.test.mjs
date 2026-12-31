// The cases for language models (play/cases_hk.json), twelve and the five of run hk4: what they call right is what the page's own rules give at the saved moment.
// play/expect_hk.py asks the Python rules the same.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hhmm } from '../site/js/texts.js';
import { sayByRules } from '../site/js/say.js';
import { testPage } from './world.mjs';

const { cases } = JSON.parse(readFileSync(new URL('../play/cases_hk.json', import.meta.url), 'utf8'));

test('twelve cases, each with a name that says nothing, and five for run hk4', () => {
  assert.deepEqual(cases.map(({ id }) => id), [...Array.from({ length: 12 }, (_, i) => `h${String(i + 1).padStart(2, '0')}`), 'h05s', 'n01', 'n02', 'n03', 'n04']);
  const [first, again] = ['h05', 'h05s'].map((name) => cases.find(({ id }) => id === name));
  assert.deepEqual([again.say, again.conditions], [first.say, first.conditions]);
});

test('the plans and places of the cases are those of the rules', async () => {
  let checked = 0;
  for (const { id, conditions } of cases) {
    for (const rule of conditions) {
      const page = await testPage();
      await page.openPlaces(true);
      const go = (name) => { page.setPlace(page.resolve(name).place); return page.view(); };
      if (rule.rule === 'plan') {
        page.setWishes({ carM: rule.car_m, walkM: rule.walk_m ?? 420 });
        for (const [at, place, code] of rule.stops) { assert.match(at, /^\d\d:\d\d$/); assert.equal(go(place).choice.go?.code ?? null, code, `${id} ${place}`); checked += 1; }
      } else if (rule.rule === 'place') {
        page.setWishes({ carM: rule.car_m ?? 2 });
        assert.equal(go(rule.place).choice.go?.code ?? null, rule.go, `${id} ${rule.place}`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 19);
});

test('the fixed rules read the same plan from the sentences without a second message', async () => {
  for (const id of ['h01', 'h02', 'n03']) {
    const { say, conditions } = cases.find((one) => one.id === id);
    const page = await testPage();
    await sayByRules(page, say[0]);
    assert.deepEqual(page.view().planned.stops.map(({ at, place, go }) => [hhmm(at), place.tc, go?.code ?? null]), conditions.find(({ rule }) => rule === 'plan').stops, id);
  }
});
