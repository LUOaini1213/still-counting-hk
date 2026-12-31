// The one read that this site shares with every other website, through its action bridge: "is there a car park near this place that
// passes?" When another site's assistant asks this network, its page loads the bridge in a hidden frame on this site's address, and
// this code runs there. It reads the official numbers of that moment. It has no page and no visitor data.
import { createFeed } from '../js/feed.js';
import { createPage } from '../js/page.js';
import { RULES } from '../js/rules.js';
import { pageActions } from '../site-actions.js';

let ready = null;
/** A page object without a page: the numbers are read again when they are older than two minutes. */
async function quietPage() {
  ready ??= (async () => {
    const page = createPage({ feed: createFeed() });
    page.setLang('en');
    await page.start();
    return page;
  })();
  const page = await ready;
  await page.tick();
  return page;
}

export function sharedReads(getPage = quietPage) {
  // The same checks and the same words as on the page. Only the name and the effect differ, because here nothing is shown.
  const { description, inputSchema } = pageActions({}).find(({ name }) => name === 'check_place');
  return [{
    name: 'check_place_nearby',
    description: description.replace('Show the car parks near one place on the page and check them.', 'Check the car parks near one place in Hong Kong.'),
    effect: 'read',
    inputSchema,
    availability: 'bridge',
    callerOrigins: ['*'], // the answers hold public data only
    execute: async (args) => {
      const page = await getPage();
      page.setWishes({ carM: RULES.carM, walkM: RULES.nearM }); // nothing stays from the question before
      return pageActions(page, { hasDriver: false }).find(({ name }) => name === 'check_place').execute(args);
    },
  }];
}

/** Register the shared read. The runtime calls this export. */
export function registerActions(actions) {
  for (const definition of sharedReads()) actions.register(definition);
}
