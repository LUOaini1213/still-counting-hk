// What the fixed rules alone make of the drivers' sentences of the third and the fourth round, without a language model.
//
//     node play/rules_only.mjs
//
// The conditions are those of cases_hk.json, without the ones that ask whether an action was called. play/rescore.py prints the same count for the models.
import { readFileSync } from 'node:fs';
import { sayByRules } from '../site/js/say.js';
import { hhmm } from '../site/js/texts.js';
import { testPage } from '../tests/world.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const cases = Object.fromEntries(read('cases_hk.json').cases.map((one) => [one.id, one]));

async function count(one) {
  const page = await testPage();
  let reply = '';
  for (const said of one.say) ({ reply } = await sayByRules(page, said));
  const view = page.view();
  const stops = (view.planned?.stops ?? []).map((stop) => [stop.at === null ? null : hhmm(stop.at), page.texts.name(stop.place), stop.go?.code ?? null]);
  const place = page.texts.name(view.place);
  const go = view.choice.go?.code ?? null;
  const says = (some) => some.some((pattern) => new RegExp(pattern).test(reply));
  const set = (asked) => (!('car_m' in asked) || Math.abs(view.carM - asked.car_m) < 1e-6) && (!('walk_m' in asked) || Math.abs(view.walkM - asked.walk_m) < 1e-6);
  const rules = {
    plan: (asked) => set(asked) && JSON.stringify(stops) === JSON.stringify(asked.stops),
    place: (asked) => set(asked) && place === asked.place && go === asked.go,
    place_or_stop: (asked) => (place === asked.place && go === asked.go) || stops.some(([, name, code]) => name === asked.place && code === asked.go),
    no_plan: () => !stops.length,
    says: (asked) => says(asked.any),
    says_not: (asked) => !says(asked.any),
  };
  const asked = one.conditions.filter(({ rule }) => !rule.startsWith('called'));
  return { of: asked.length, missed: asked.filter((each) => !rules[each.rule](each)).map(({ rule }) => rule) };
}

for (const run of ['hk3', 'hk4']) {
  let met = 0;
  let of = 0;
  const missed = [];
  for (const { case: id } of read(`../results/conversations/${run}.json`).conversations) {
    const found = await count(cases[id]);
    of += found.of;
    met += found.of - found.missed.length;
    if (found.missed.length) missed.push(`${id} (${found.missed.join(', ')})`);
  }
  console.log(`${run}  fixed rules alone: ${met} of ${of}. Not met: ${missed.join('; ')}`);
}
