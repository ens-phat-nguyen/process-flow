// The finished pages, opened from disk with the network off, in three browser engines.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { faults } from './geometry.mjs';

// ENGINE=webkit runs one engine only, so that the three can run side by side, each in its own folder.
const only = process.env.ENGINE;
const out = resolve(`test/out/browser${only ? `-${only}` : ''}`);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// Side by side, the cases are made once beforehand: two runs must not write them at the same time.
if (!only) execFileSync('node', ['test/cases/make.mjs']);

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
for (const name of ['good-hall', 'good-adoption', 'good-hiring']) {
  const data = JSON.parse(readFileSync(`test/cases/${name}.json`, 'utf8'));
  data.ends.reverse();
  writeFileSync(`${out}/${name}.reordered.json`, JSON.stringify(data));
  execFileSync('node', ['skill/scripts/flow.mjs', 'build', `${out}/${name}.reordered.json`, '-o', `${out}/${name}.reordered.html`]);
}
console.log('long case steps:', long.steps.length);

for (const engine of [chromium, webkit, firefox].filter((e) => !only || e.name() === only)) {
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
  // Labels, frames and boxes, in all three widths.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    for (const [i, name] of names.entries()) {
      await page.goto(`file://${out}/${name}.html`);
      await page.waitForSelector('.wire path.stroke', { state: 'attached' });
      await page.waitForTimeout(200);
      assert.deepEqual(await faults(page, JSON.parse(readFileSync(files[i], 'utf8'))), [], `${engine.name()} ${viewport.width} ${name}`);
    }
    // The order in which the ends are written changes nothing in the picture.
    for (const name of ['good-hall', 'good-adoption', 'good-hiring']) {
      const drawn = async (file) => {
        await page.goto('about:blank');
        await page.goto(`file://${out}/${file}.html`);
        await page.waitForSelector('.wire path.stroke', { state: 'attached' });
        await page.waitForTimeout(300);
        return page.evaluate(() => [
          ...[...document.querySelectorAll('.react-flow__node')].map((n) => `${n.dataset.id} ${n.style.transform}`),
          ...[...document.querySelectorAll('.wire.main path.stroke')].map((p) => p.getAttribute('d')),
        ].sort());
      };
      assert.deepEqual(await drawn(`${name}.reordered`), await drawn(name), `${engine.name()} ${viewport.width} ${name}: the order of the ends changes the picture`);
    }
    await page.close();
    console.log('ok', engine.name(), `geometry ${viewport.width}`);
  }
  // Two who decide together are shown everywhere.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`file://${out}/good-adoption.html`);
    await page.waitForSelector('.react-flow__node');
    const card = page.locator('.react-flow__node[data-id="ok"]');
    assert.match(await card.innerText(), /Volunteer and Shelter lead decide/);
    await card.locator('.head').click();
    await page.waitForSelector('.detail h2');
    assert.match(await page.innerText('.detail'), /Decided by\s+Volunteer\s+Shelter lead/);
    await page.goto(`file://${out}/good-adoption.html#people`);
    for (const who of ['Volunteer', 'Shelter lead']) assert.match(await page.locator('.panel', { has: page.locator('b', { hasText: who }) }).innerText(), /Is the home suitable\?/, who);
    await page.goto(`file://${out}/good-adoption.html#rules`);
    assert.match(await page.innerText('.page'), /Volunteer and Shelter lead\s+Is the home suitable\?/);
    await page.goto(`file://${out}/good-hall.html#rules`);
    assert.match(await page.innerText('.page'), /Quản lý nhà văn hoá và Người thuê\s+Người thuê đồng ý giá không\?/);
    // The normal path goes on to the last end, not to the refusal that is written first.
    await page.goto(`file://${out}/good-hall.html`);
    await page.waitForSelector('.wire.main path.stroke', { state: 'attached' });
    assert.ok((await page.locator('.wire.main').count()) >= 9, 'the normal path stops early');
    await page.close();
  }

  // Tabs of its own, seven in all: every one reachable, no name shown half, cards and details, marks in the flow.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    const where = `${engine.name()} tabs ${viewport.width}`;
    const context = await browser.newContext({ viewport, offline: true });
    const page = await context.newPage();
    const wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
    await page.goto(`file://${out}/good-tabs.html`);
    await page.waitForSelector('.react-flow__node');
    await page.waitForTimeout(300);
    const tabs = page.locator('.views a');
    assert.equal(await tabs.count(), 7, where);
    const half = () =>
      page.evaluate(() => {
        const box = document.querySelector('.views').getBoundingClientRect();
        return [...document.querySelectorAll('.views a')].filter((a) => {
          const r = a.getBoundingClientRect();
          const inView = r.right > box.left + 1 && r.left < box.right - 1;
          const whole = r.left >= box.left - 1 && r.right <= box.right + 1;
          const cut = [...a.children].some((c) => c.scrollWidth > c.clientWidth + 1);
          return inView && (cut || (!whole && getComputedStyle(a.firstElementChild).visibility !== 'hidden'));
        }).length;
      });
    assert.equal(await half(), 0, `${where}: a tab name is cut`);
    const overflow = await page.evaluate(() => document.querySelector('.views').scrollWidth > document.querySelector('.views').clientWidth + 2);
    assert.equal(await page.locator('.slide.right').isVisible(), overflow, `${where}: the sign of more tabs`);
    if (overflow) {
      for (let i = 0; i < 8 && (await page.locator('.slide.right').isEnabled()); i++) {
        await page.click('.slide.right');
        await page.waitForTimeout(600);
        assert.equal(await half(), 0, `${where}: a tab name is cut after sliding`);
      }
      assert.ok(await page.locator('.slide.left').isEnabled(), where);
    }
    for (let i = 3; i < 7; i++) {
      await page.evaluate((hash) => (location.hash = hash), `#t${i - 2}`);
      await page.waitForSelector('.things > li');
      await page.waitForTimeout(150);
      assert.equal(await page.locator('.things > li').count(), [3, 25, 3, 1][i - 3], where);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.page *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length), 0, `${where}: sideways in tab ${i}`);
      assert.ok(await page.locator(`.views a[href="#t${i - 2}"] b`).isVisible(), `${where}: the current tab is out of sight`);
    }
    // A thing opens with what uses it; the step shows it back under the name of the tab; the flow marks the step.
    await page.evaluate(() => (location.hash = '#t3'));
    await page.locator('.things .person', { hasText: 'Ứng viên đổi ý' }).click();
    await page.waitForSelector('.detail h2');
    assert.match(await page.innerText('.detail'), /Dùng ở[\s\S]*Ứng viên ký thư mời/, where);
    await page.click('.show-flow');
    await page.waitForSelector('.marked');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.detail').count(), 0, where);
    assert.ok((await page.locator('.box.selected').count()) >= 2, `${where}: nothing is marked`);
    assert.ok((await page.locator('.box.faded').count()) > 3, where);
    const seen = await page.evaluate(() => {
      const view = document.querySelector('.react-flow').getBoundingClientRect();
      return [...document.querySelectorAll('.box.selected .head')].some((b) => ((r) => r.top < view.bottom && r.bottom > view.top && r.left < view.right && r.right > view.left)(b.getBoundingClientRect()));
    });
    assert.ok(seen, `${where}: the marked boxes are out of sight`);
    await page.locator('.box.selected .head').first().click();
    await page.waitForSelector('.detail h2');
    assert.match(await page.innerText('.detail'), /Rủi ro[\s\S]*Ứng viên đổi ý/, `${where}: the step does not show its thing`);
    assert.equal(await page.locator('.box.faded').count(), 0, where);
    // From the flow, a chip of a thing keeps the flow beside it.
    await page.locator('.detail .links-to a', { hasText: 'Ứng viên đổi ý' }).click();
    await page.waitForFunction(() => document.querySelector('.detail h2')?.textContent.includes('đổi ý'));
    assert.match(page.url(), /#flow\//, where);
    await page.fill('.search input', 'mẫu số 17');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.detail h2')?.textContent.includes('Mẫu số 17'));
    // A label of a fact breaks inside a word only when that word alone is wider than what holds it.
    const broken = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.facts dt, .detail dt')].flatMap((dt) => {
          const room = dt.closest('.panel, .body').clientWidth - 40;
          const text = dt.firstChild;
          const ruler = document.createElement('canvas').getContext('2d');
          ruler.font = getComputedStyle(dt).font;
          return [...text.textContent.matchAll(/\S+/g)]
            .filter((m) => {
              const range = document.createRange();
              range.setStart(text, m.index);
              range.setEnd(text, m.index + m[0].length);
              return range.getClientRects().length > 1 && ruler.measureText(m[0]).width < room;
            })
            .map((m) => m[0]);
        }),
      );
    await page.evaluate(() => (location.hash = '#t4'));
    await page.waitForSelector('.things .facts dt');
    assert.deepEqual(await broken(), [], `${where}: a label on a card is broken inside a word`);
    await page.locator('.things .person', { hasText: 'Lịch chung' }).click();
    await page.waitForSelector('.detail dt');
    assert.deepEqual(await broken(), [], `${where}: a label in the detail is broken inside a word`);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.facts dt, .facts dd, .detail dt, .detail dd')].filter((e) => e.getBoundingClientRect().right > e.closest('.panel, .body').getBoundingClientRect().right + 1).length), 0, `${where}: a fact runs out of its card`);
    assert.deepEqual(wrong, [], where);
    await context.close();
    console.log('ok', where);
  }

  // A tab as a grid, and the text of files: in three widths, by pointer and by keyboard.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
    const where = `${engine.name()} grid and files ${viewport.width}`;
    const context = await browser.newContext({ viewport, offline: true });
    const page = await context.newPage();
    const wrong = [];
    page.on('pageerror', (e) => wrong.push(e.message));
    page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
    page.on('request', (r) => /^(file|data):/.test(r.url()) || wrong.push(`request ${r.url()}`));
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.page, .detail .body')].some((e) => e.scrollWidth > e.clientWidth + 1));

    await page.goto(`file://${out}/good-grid.html#t1`);
    await page.waitForSelector('table.grid');
    assert.deepEqual(await page.locator('.grid thead th').allInnerTexts(), ['An', 'Binh', 'Chi', 'Dung'], where);
    assert.deepEqual(await page.locator('.group-row').allInnerTexts(), ['Shared by several', 'Only An', 'Only Chi', 'Only Dung', 'Linked to none of them'], where);
    assert.equal(await page.locator('.grid tbody tr:not(.group-row)').count(), 8, where);
    assert.equal(await page.locator('.grid .dot').count(), 14, where);
    assert.equal(await sideways(), false, `${where}: the page runs sideways`);
    // Names stay while the columns slide.
    const stays = await page.evaluate(async () => {
      const wrap = document.querySelector('.grid-wrap');
      const name = document.querySelector('.grid th[scope="row"]');
      const before = name.getBoundingClientRect().left;
      wrap.scrollLeft = 1000;
      await new Promise((done) => requestAnimationFrame(done));
      const moved = Math.abs(name.getBoundingClientRect().left - before);
      wrap.scrollLeft = 0;
      return moved;
    });
    assert.ok(stays < 1, `${where}: the names slide away`);
    // A dot has words, is reached by the keyboard and opens the same panel as a card does.
    const dot = page.getByRole('button', { name: 'Spiral mixer is linked to Binh' });
    await dot.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.detail h2');
    assert.match(await page.innerText('.detail'), /Spiral mixer[\s\S]*Binh/, where);
    assert.ok(await page.locator('.grid tr.selected').count() === 1, where);
    await page.keyboard.press('Escape');
    await page.locator('.grid thead th button', { hasText: 'Chi' }).click();
    await page.waitForFunction(() => document.querySelector('.detail h2')?.textContent === 'Chi');

    for (const [name, columns] of [['good-grid-steps', 5], ['good-grid-stages', 3], ['good-grid-tab', 7]]) {
      await page.goto(`file://${out}/${name}.html#t1`);
      await page.waitForSelector('table.grid');
      assert.equal(await page.locator('.grid thead th').count(), name === 'good-grid-tab' ? 8 : columns, `${where} ${name}`);
      assert.equal(await sideways(), false, `${where} ${name}`);
    }

    // Files: the words are on the screen, and nothing in them ran, loaded or became a part of the page.
    await page.goto(`file://${out}/files-shop.html`);
    await page.waitForSelector('.react-flow__node');
    await page.locator('.react-flow__node[data-id="a"] .head').click();
    await page.waitForSelector('.detail .file');
    await page.click('.read-file');
    const text = await page.innerText('.detail');
    assert.match(text, /What the file says[\s\S]*Copied from files\/open\/checklist\.md on \d{1,2} \w+ \d{4}\. This page does not change/, where);
    assert.ok(text.includes('<script>window.hacked = 2</script>') && text.includes('onerror="window.hacked = 3"'), `${where}: HTML is not shown as words`);
    assert.equal(await page.evaluate(() => window.hacked), undefined, `${where}: something in a file ran`);
    assert.equal(await page.locator('.sheet img, .sheet script, .sheet a, .sheet iframe').count(), 0, where);
    assert.ok((await page.locator('.sheet table td').count()) === 6 && (await page.locator('.sheet li.task').count()) === 5, `${where}: Markdown is not formatted`);
    assert.equal(await page.evaluate(() => scrollY + document.querySelector('.app').scrollTop + document.body.scrollTop), 0, `${where}: the whole page moved`);
    assert.equal(await sideways(), false, `${where}: the file runs sideways`);
    await page.goto(`file://${out}/files-shop.html#flow`);
    await page.locator('.react-flow__node[data-id="b"] .head').click();
    await page.waitForSelector('.detail .file .plain-text');
    assert.equal(await page.locator('.detail .file').count(), 2, where);
    assert.ok((await page.innerText('.plain-text')).includes('<b>not bold</b>'), where);
    assert.equal(await sideways(), false, `${where}: plain text runs sideways`);
    assert.deepEqual(wrong, [], where);
    await context.close();
    console.log('ok', where);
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
