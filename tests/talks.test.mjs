// The recorded conversations: every counted one is public, and the page talk.html leaves out no sentence and no miss.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const { runs } = JSON.parse(read('results/real-models.json'));
const talksOf = (run) => JSON.parse(read(`results/conversations/${run}.json`)).conversations;
/** The last words of each turn. A sentence beside a call is no answer. */
const answers = (talks) => talks.flatMap(({ turns }) => turns.map(({ steps }) => steps.at(-1)).filter(({ words }) => words));

test('every counted conversation is there, with its model, its calls and their results', () => {
  for (const { run, conversations, conversations_played: played, counts } of runs) {
    const talks = talksOf(run);
    assert.equal(talks.length, played, run);
    assert.deepEqual(talks.map(({ case: name, model }) => `${name} ${model}`).sort(), conversations.map(({ case: name, model }) => `${name} ${model}`).sort(), run);
    assert.equal(answers(talks).length, counts.answers_in_words, run);
    for (const { turns } of talks) for (const { steps } of turns) for (const step of steps) assert.ok(step.words || (step.call.startsWith('website_') && step.result), run);
    assert.doesNotMatch(read(`results/conversations/${run}.json`), /[A-Za-z]:[\\/]|stand-in|requestId/, run);
  }
});

test('the page shows the last two rounds word for word, each for itself, with its misses', () => {
  const page = read('site/talk.html');
  const plain = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  for (const name of ['hk4', 'hk3']) {
    const round = page.split(`id="${name}"`)[1].split('</section>')[0];
    const { counts } = runs.find((one) => one.run === name);
    const talks = talksOf(name);
    for (const { case: id, turns } of talks) {
      const part = round.split(`id="${id}"`)[1].split('</li>')[0];
      for (const { driver, steps, lines_of_the_page: lines } of turns) for (const text of [driver, ...steps.flatMap(({ words }) => words?.split('\n\n') ?? []), ...lines]) assert.ok(part.includes(plain(text)), `${id}: ${text}`);
    }
    assert.equal((round.match(/class="found false"/g) ?? []).length, counts.found_by_reading.false_sentences, name);
    assert.deepEqual([...round.matchAll(/class="talk" id="([hn]\d+s?)"/g)].map(([, id]) => id).sort(), talks.map(({ case: id }) => id).sort());
    const { met, of } = counts.conditions_of_the_cases;
    for (const count of [talks.length, `${met}/${of}`, counts.found_by_reading.numbers_read, counts.found_by_reading.false_sentences]) assert.ok(round.includes(`<b class="paint">${count}</b>`), `${name}: ${count}`);
  }
  assert.ok(!page.includes('17次') && !page.includes('152'), 'the rounds are never added together');
  assert.ok(read('site/index.html').includes('兩輪對話的紀錄'));
});
