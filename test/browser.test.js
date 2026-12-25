import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import * as playwright from 'playwright-core';

// BROWSER can be msedge, chrome, firefox or webkit.
const name = process.env.BROWSER ?? 'msedge';
const lib = readFileSync(new URL('../index.js', import.meta.url));

const list = (panel) => `<!doctype html><style>body{margin:0}#p{${panel ? 'height:400px;overflow:auto' : ''}}</style>
<div id="top" style="height:0"></div><div id="p"></div><a id="next" href="/item">item</a>
<script type="module">
import { keepScroll } from '/index.js';
let pages = 0;
const add = () => { pages++; for (let i = 0; i < 20; i++) {
  const d = document.createElement('div'); d.style.height = '100px';
  d.dataset.scrollKey = pages + '-' + i; d.textContent = d.dataset.scrollKey; p.append(d); } };
add();
window.add = add;
window.keeper = keepScroll({ target: ${panel ? 'p' : 'window'}, timeout: 500, getState: () => ({ pages }),
  restore: async (s) => { await new Promise(r => setTimeout(r, 50));
    while (pages < s.pages) add();
    if (sessionStorage.renamed) document.querySelector('[data-scroll-key="3-5"]').dataset.scrollKey = 'x';
    if (sessionStorage.short) while (p.lastChild.dataset.scrollKey !== '3-6') p.lastChild.remove();
    if (sessionStorage.wheel) dispatchEvent(new WheelEvent('wheel'));
    if (sessionStorage.smooth) document.documentElement.style.scrollBehavior = 'smooth';
    if (sessionStorage.banner) document.querySelector('#top').style.height = '300px'; } });
window.first = () => { const t = ${panel ? 'p.getBoundingClientRect().top' : '0'};
  const e = [...document.querySelectorAll('[data-scroll-key]')].find(e => e.getBoundingClientRect().bottom > t);
  return [e.textContent, Math.round(e.getBoundingClientRect().top - t)]; };
</script>`;

let server, browser, base;
before(async () => {
  server = createServer((req, res) => {
    const js = req.url === '/index.js';
    res.setHeader('content-type', js ? 'text/javascript' : 'text/html');
    res.setHeader('cache-control', 'no-store'); // also turns off the back/forward cache
    res.end(js ? lib : req.url === '/item' ? 'item' : list(req.url === '/panel'));
  }).listen(0);
  base = `http://localhost:${server.address().port}`;
  browser = await (playwright[name]?.launch() ?? playwright.chromium.launch({ channel: name }));
});
after(async () => { await browser?.close(); server.closeAllConnections(); server.close(); });

async function open(t, path) {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(base + path);
  assert.equal(await page.evaluate(() => keeper.restored), false);
  return page;
}
const scrollTo = (page, y) => page.evaluate((y) => { add(); add(); (p.scrollHeight > p.clientHeight ? p : window).scrollTo(0, y); }, y);
async function leaveAndReturn(page) {
  await page.evaluate(() => { location.href = '/item'; });
  await page.waitForURL('**/item');
  await page.goBack();
  await page.waitForFunction(() => window.keeper);
}

for (const path of ['/list', '/panel']) {
  test(`${path}: returns to the same item on a later page`, async (t) => {
    const page = await open(t, path);
    await scrollTo(page, 4530);
    assert.deepEqual(await page.evaluate(() => first()), ['3-5', -30]);
    await leaveAndReturn(page);
    assert.equal(await page.evaluate(() => keeper.restored), true);
    assert.deepEqual(await page.evaluate(() => first()), ['3-5', -30]);
  });
}

test('finds the item when content above it has grown', async (t) => {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  await page.evaluate(() => { sessionStorage.banner = 1; });
  await leaveAndReturn(page);
  assert.equal(await page.evaluate(() => keeper.restored), true);
  assert.deepEqual(await page.evaluate(() => [...first(), scrollY]), ['3-5', -30, 4830]);
});

test('a new visit through a link starts at the top', async (t) => {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  await page.waitForTimeout(150);
  await page.goto(base + '/item');
  await page.goto(base + '/list');
  assert.equal(await page.evaluate(() => keeper.restored), false);
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test('stops when the user scrolls during the restore', async (t) => {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  await page.evaluate(() => { sessionStorage.wheel = 1; });
  await leaveAndReturn(page);
  assert.equal(await page.evaluate(() => keeper.restored), false);
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test('does not save the position of the next page in a single page app', async (t) => {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  await page.waitForTimeout(150);
  const read = () => page.evaluate(() => Object.entries(sessionStorage).find(([k]) => k.startsWith('scrollkeep:'))[1]);
  const saved = await read();
  await page.evaluate(() => { history.pushState(null, '', '/other'); scrollTo(0, 0); });
  await page.waitForTimeout(150);
  assert.equal(await read(), saved);
});

test('stop and forget clean up', async (t) => {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  const left = await page.evaluate(async () => {
    keeper.save(); keeper.forget(); keeper.stop(); scrollTo(0, 100); document.body.click();
    await new Promise((r) => setTimeout(r, 150));
    return [sessionStorage.length, history.scrollRestoration];
  });
  assert.deepEqual(left, [0, 'auto']);
});

test('a reload returns to the same item', async (t) => {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  await page.reload();
  assert.equal(await page.evaluate(() => keeper.restored), true);
  assert.deepEqual(await page.evaluate(() => first()), ['3-5', -30]);
});

async function returnWith(t, flag) {
  const page = await open(t, '/list');
  await scrollTo(page, 4530);
  await page.evaluate((flag) => { sessionStorage[flag] = 1; }, flag);
  await leaveAndReturn(page);
  return [await page.evaluate(() => keeper.restored), page];
}

test('uses the old pixel position when the item is gone', async (t) => {
  const [restored, page] = await returnWith(t, 'renamed');
  assert.equal(restored, false);
  assert.equal(await page.evaluate(() => scrollY), 4530);
});

test('shows the item when the list is too short to scroll that far', async (t) => {
  const [restored, page] = await returnWith(t, 'short');
  assert.equal(restored, true);
  assert.ok(await page.evaluate(() => {
    const { top, bottom } = document.querySelector('[data-scroll-key="3-5"]').getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  }));
});

test('jumps at once on pages with smooth scrolling', async (t) => {
  const [restored, page] = await returnWith(t, 'smooth');
  assert.equal(restored, true);
  assert.deepEqual(await page.evaluate(() => first()), ['3-5', -30]);
});
