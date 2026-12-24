// The finished pages, opened from disk with the network off, in three browser engines.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const out = resolve('test/out/browser');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
execFileSync('node', ['test/cases/make.mjs']);

// The long case again, with ids that would be noticed if they showed anywhere.
const long = JSON.parse(readFileSync('test/cases/good-long.json', 'utf8'));
const ids = new Map();
for (const list of ['roles', 'starts', 'steps', 'decisions', 'ends']) for (const x of long[list] ?? []) ids.set(x.id, `zq_${ids.size}`);
const swap = (key, value) => (['id', 'to', 'from', 'role', 'decider', 'lead'].includes(key) ? (ids.get(value) ?? value) : value);
writeFileSync(`${out}/coded.json`, JSON.stringify(long, swap));

const files = [
  ...['test/cases', 'examples'].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => `${dir}/${f}`)).filter((f) => !/test\/cases\/bad/.test(f)),
  `${out}/coded.json`,
];
const names = files.map((f) => {
  const name = f.split('/').pop().replace('.json', '');
  execFileSync('node', ['skill/scripts/flow.mjs', 'build', f, '-o', `${out}/${name}.html`]);
  return name;
});
console.log('long case steps:', long.steps.length);

for (const engine of [chromium, webkit, firefox]) {
  const browser = await engine.launch();
  for (const name of names) {
    for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
      const where = `${engine.name()} ${device} ${name}`;
      const context = await browser.newContext({ viewport, offline: true });
      const page = await context.newPage();
      const wrong = [];
      page.on('pageerror', (e) => wrong.push(e.message));
      page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
      page.on('request', (r) => /^(file|data):/.test(r.url()) || wrong.push(`request ${r.url()}`));
      const started = Date.now();
      await page.goto(`file://${out}/${name}.html`);
      await page.waitForSelector('.react-flow__node');
      await page.waitForSelector('.wire.main path.stroke', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(500);
      assert.ok(Date.now() - started < 8000, `${where}: slow to draw`);
      assert.ok(await page.title(), where);

      const seen = await page.evaluate(() => {
        const width = document.querySelector('.react-flow').getBoundingClientRect();
        const visible = (r) => r.top < width.bottom && r.bottom > width.top;
        const boxes = [...document.querySelectorAll('.react-flow__node')].map((n) => ({ id: n.dataset.id, r: n.getBoundingClientRect(), inside: n.querySelector('.box') }));
        const top = boxes.reduce((x, y) => (y.r.top < x.r.top ? y : x)).r;
        const middle = (top.left + top.right) / 2;
        const off = (r) => visible(r) && ((r.left < width.left && r.right > width.left + 1) || (r.right > width.right && r.left < width.right - 1));
        const labels = [...document.querySelectorAll('.react-flow__edgelabel-renderer .label')].map((l) => l.getBoundingClientRect());
        return {
          // The normal path: the boxes the middle line runs through.
          cut: boxes.filter((b) => b.r.left < middle && b.r.right > middle && (b.r.left < width.left || b.r.right > width.right)).length,
          side: [...boxes.map((b) => b.r), ...labels].filter(off).length,
          spilled: boxes.filter((b) => b.inside && !b.inside.classList.contains('big') && b.inside.scrollHeight > b.inside.clientHeight + 2).map((b) => b.id),
          pageWider: document.documentElement.scrollWidth > innerWidth,
        };
      });
      // Lines and their words against the headers of the stages, and the main path against its boxes.
      const geometry = await page.evaluate(() => {
        const textRect = (el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].filter((r) => r.width > 0);
        };
        const words = [...document.querySelectorAll('.box.big')].flatMap((box) =>
          [...box.querySelectorAll('.icon, .title > span, .fact, .subtitle > span, .asks')].flatMap((el) =>
            (el.tagName === 'svg' ? [el.getBoundingClientRect()] : textRect(el)).map((r) => ({ r, what: `${box.querySelector('.title').textContent}: ${el.textContent}` })),
          ),
        );
        const inside = (p, r) => p.x > r.left - 1 && p.x < r.right + 1 && p.y > r.top - 1 && p.y < r.bottom + 1;
        const steps = [...document.querySelectorAll('.react-flow__node')].filter((n) => !n.querySelector('.box.big')).map((n) => n.getBoundingClientRect());
        const crossed = new Set();
        let loose = 0;
        let mains = 0;
        for (const path of document.querySelectorAll('.wire path.stroke')) {
          const screen = path.getScreenCTM();
          const at = (d) => path.getPointAtLength(d).matrixTransform(screen);
          for (let d = 0, length = path.getTotalLength(); d <= length; d += 2) for (const w of words) if (inside(at(d), w.r)) crossed.add(w.what);
          if (!path.closest('.wire.main')) continue;
          mains++;
          const start = at(0);
          if (!steps.some((r) => start.x > r.left && start.x < r.right && Math.abs(start.y - r.bottom) < 2)) loose++;
        }
        for (const label of document.querySelectorAll('.react-flow__edgelabel-renderer .label')) {
          const a = label.getBoundingClientRect();
          for (const { r, what } of words) if (a.left < r.right && r.left < a.right && a.top < r.bottom && r.top < a.bottom) crossed.add(what);
        }
        return { crossed: [...crossed], loose, mains };
      });
      assert.ok(geometry.mains > 0, `${where}: no main path found`);
      assert.equal(geometry.loose, 0, `${where}: the main path does not start at a box`);
      assert.deepEqual(geometry.crossed, [], `${where}: a line or its words cross the header of a stage`);
      assert.equal(seen.cut, 0, `${where}: the normal path is cut at the edge`);
      if (device === 'phone') assert.equal(seen.side, 0, `${where}: a box or a label runs off the edge of the first view`);
      assert.deepEqual(seen.spilled, [], `${where}: text does not fit its box`);
      assert.equal(seen.pageWider, false, `${where}: the page scrolls sideways`);

      // Every view, and the detail of the first and last few boxes: no internal code anywhere.
      let text = await page.innerText('body');
      for (const view of await page.locator('.views a').all()) {
        await view.click();
        text += await page.innerText('body');
      }
      await page.locator('.views a').first().click();
      await page.waitForSelector('.react-flow__node');
      const parts = await page.evaluate(() => [...document.querySelectorAll('.react-flow__node')].length);
      for (let i = 1; i <= parts + 8; i += device === 'phone' ? 5 : 1) {
        await page.evaluate((hash) => (location.hash = hash), `#flow/p${i}`);
        await page.waitForTimeout(20);
        text += await page.innerText('body');
      }
      assert.ok(!/zq_\d|undefined|\[object|NaN/.test(text), `${where}: a code or a broken value shows`);
      assert.ok((await page.locator('.detail').count()) <= 1, where);

      // Search opens a part.
      await page.evaluate(() => (location.hash = '#flow'));
      const first = await page.locator('.react-flow__node .title, .react-flow__node b').first().innerText();
      await page.fill('.search input', first.split('\n')[0]);
      await page.keyboard.press('Enter');
      await page.waitForSelector('.detail h2');
      assert.ok((await page.locator('#licenses').textContent()).includes('MIT'), where);
      assert.deepEqual(wrong, [], where);
      await context.close();
    }
    console.log('ok', engine.name(), name);
  }
  // In a short window every part's detail can be read to its end.
  for (const viewport of [{ width: 1280, height: 720 }, { width: 960, height: 540 }]) {
    for (const name of names) {
      const context = await browser.newContext({ viewport, offline: true });
      const page = await context.newPage();
      await page.goto(`file://${out}/${name}.html`);
      await page.waitForSelector('.react-flow__node');
      let seen = 0;
      for (let i = 1; i <= 80; i++) {
        const lost = await page.evaluate(async (hash) => {
          location.hash = hash;
          await new Promise((done) => setTimeout(done, 30));
          const body = document.querySelector('.detail .body');
          if (!body?.lastElementChild) return null;
          body.scrollTop = body.scrollHeight;
          return Math.round(body.lastElementChild.getBoundingClientRect().bottom - innerHeight);
        }, `#flow/p${i}`);
        if (lost === null) continue;
        seen++;
        assert.ok(lost <= 0, `${engine.name()} ${viewport.width}x${viewport.height} ${name} p${i}: ${lost}px of the detail cannot be reached`);
      }
      assert.ok(seen > 0, `${name}: no detail opened`);
      await context.close();
    }
    console.log('ok', engine.name(), `short window ${viewport.width}x${viewport.height}`);
  }
  await browser.close();
}
