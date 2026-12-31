// The saved moment as the page sees it, for the tests: 25 December 2026, 14:34.
import { readFileSync } from 'node:fs';
import { carParksOf, worldOf } from '../site/js/feed.js';
import { createPage } from '../site/js/page.js';
import { isoHk } from '../site/js/time.js';

export const data = (name) => JSON.parse(readFileSync(new URL(`../site/data/${name}`, import.meta.url), 'utf8'));

export function savedWorld() {
  const saved = data('saved.json');
  return worldOf({ saved, carParks: carParksOf(data('carparks.json')) });
}

const READINGS = JSON.parse(readFileSync(new URL('../data/readings.json', import.meta.url), 'utf8'));

/** A page whose "live" numbers are the ones of the saved moment. */
export async function testPage() {
  const world = { ...savedWorld(), kind: 'live', listed: 1 };
  const feed = { own: async (name) => data(name), savedMoment: async () => savedWorld(), live: async () => world, fullList: async () => null, readPast: async (at) => {
    const i = READINGS.times.indexOf(isoHk(at));
    return i < 0 ? null : { at, numbers: Object.fromEntries(Object.entries(READINGS.show).filter(([, shown]) => Number.isInteger(shown[i])).map(([code, shown]) => [code, shown[i]])) };
  } };
  const page = createPage({ feed, now: () => world.at });
  await page.start();
  return page;
}
