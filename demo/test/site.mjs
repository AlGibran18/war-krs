// The finished pages on a local server, for the tests in a real browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before } from 'node:test';
import { render } from '../build.mjs';
import { folders } from '../page.mjs';
import { serve, startBrowser } from './browser.mjs';

export const files = new Map(Object.entries(folders).flatMap(([lang, names]) => {
  const { pages } = render(lang);
  return Object.entries(names).map(([kind, folder]) => [`${folder}index.html`, pages[kind]]);
}));
for (const name of ['archivo.woff2', 'logo.svg']) files.set(name, readFileSync(new URL(`../${name}`, import.meta.url)));

export let site;
let browser;
before(async () => {
  site = await serve((name) => files.get(name));
  browser = await startBrowser();
});
after(async () => {
  await browser?.stop();
  await site?.stop();
});

/** Opens a page, runs the work, and fails if the page had an error. */
export async function visit(path, options, work) {
  const page = await browser.open(site.root + path, options);
  try {
    const result = await work(page);
    assert.deepEqual(page.problems, [], path);
    return result;
  } finally {
    await page.close();
  }
}
