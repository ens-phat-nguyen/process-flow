// The landing page as GitHub Pages will serve it, under /process-flow/, in three engines, four widths, two languages.
// SHOTS=<folder> keeps a full-page picture of each.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { serve } from '../scripts/serve.mjs';

const server = await serve(0);
const base = `http://localhost:${server.address().port}/process-flow/`;
const shots = process.env.SHOTS && resolve(process.env.SHOTS);
if (shots) mkdirSync(shots, { recursive: true });
const problems = [];
const check = (ok, what) => ok || (problems.push(what), console.log('FAIL', what));

for (const engine of [chromium, webkit, firefox]) {
  const browser = await engine.launch();
  for (const width of [390, 768, 1440, 1920]) {
    for (const lang of ['vi', 'en']) {
      const where = `${engine.name()} ${width} ${lang}`;
      const phone = width === 390;
      // The language comes from the browser: nothing in the address.
      const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, locale: lang === 'vi' ? 'vi-VN' : 'en-US', hasTouch: phone, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const wrong = [];
      page.on('pageerror', (e) => wrong.push(e.message));
      page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
      page.on('request', (r) => r.url().startsWith(base) || r.url().startsWith('data:') || wrong.push(`outside request ${r.url()}`));
      page.on('response', (r) => r.status() >= 400 && wrong.push(`${r.status()} ${r.url()}`));
      await page.goto(base);
      check((await page.getAttribute('html', 'lang')) === lang, `${where}: language from the browser`);
      const frame = page.frameLocator(`iframe[lang=${lang}]`);
      await frame.locator('.wire.main path.stroke').first().waitFor({ state: 'attached' });
      await page.waitForTimeout(700);

      // Lazy pictures load before the picture of the page.
      await page.evaluate(async () => {
        for (const img of document.images) if (img.offsetParent) ((img.loading = 'eager'), await img.decode().catch(() => {}));
        await document.fonts.ready;
      });

      const seen = await page.evaluate(() => {
        const rgb = (c) => c.match(/[\d.]+/g).map(Number);
        const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const behind = (el) => {
          for (; el; el = el.parentElement) {
            const c = rgb(getComputedStyle(el).backgroundColor);
            if (c.length < 4 || c[3] > 0) return c;
          }
          return [245, 248, 254];
        };
        const small = [];
        const faint = [];
        const clipped = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = walker.nextNode()); ) {
          const el = n.parentElement;
          if (!n.textContent.trim() || el.closest('script,noscript,.sr,.skip,[hidden]') || !el.checkVisibility()) continue;
          const s = getComputedStyle(el);
          const name = n.textContent.trim().slice(0, 30);
          if (parseFloat(s.fontSize) < 16 && !el.closest('code')) small.push(`${name} ${s.fontSize}`);
          const [a, b] = [lum(rgb(s.color)), lum(behind(el))].sort((x, y) => y - x);
          if ((a + 0.05) / (b + 0.05) < 4.5) faint.push(name);
          if (parseFloat(s.lineHeight) < parseFloat(s.fontSize) * 1.15) clipped.push(`${name} line ${s.lineHeight}`);
        }
        const wide = [...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && !e.closest('.sr,.skip') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName + '.' + e.className);
        const frame = [...document.querySelectorAll('iframe')].find((f) => f.checkVisibility());
        return { scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, wide, small, faint, clipped, frame: frame.getBoundingClientRect().height, video: document.getElementById('video').checkVisibility(), cookies: document.cookie, stored: localStorage.length };
      });
      check(seen.scroll <= 0 && !seen.wide.length, `${where}: sideways ${seen.scroll} ${seen.wide.slice(0, 4)}`);
      check(!seen.small.length, `${where}: small text ${seen.small.slice(0, 4)}`);
      check(!seen.faint.length, `${where}: faint text ${seen.faint.slice(0, 4)}`);
      check(!seen.clipped.length, `${where}: tight lines ${seen.clipped.slice(0, 4)}`);
      check(seen.video && !seen.cookies && !seen.stored, `${where}: video shown, nothing stored`);
      const inner = await page.frames().find((f) => f.url().endsWith(`leave-${lang}.html`)).evaluate(() => {
        const view = document.querySelector('.react-flow').getBoundingClientRect();
        const boxes = [...document.querySelectorAll('.react-flow__node')].map((n) => n.getBoundingClientRect());
        return { out: boxes.filter((r) => r.left < view.left - 1 || r.right > view.right + 1 || r.bottom > view.bottom + 1).length, zoom: new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform).a, height: innerHeight };
      });
      check(!inner.out, `${where}: ${inner.out} boxes outside the hero diagram`);
      console.log(where, `diagram height ${Math.round(seen.frame)} zoom ${inner.zoom.toFixed(2)}`);
      if (shots) await page.screenshot({ path: `${shots}/${engine.name()}-${width}-${lang}.png`, fullPage: true });
      if (shots && (width === 1440 || phone)) await page.screenshot({ path: `${shots}/first-screen-${engine.name()}-${width}-${lang}.png` });

      // The wheel over the diagram moves the page (a trackpad sends the same events).
      const box = await page.locator(`iframe[lang=${lang}]`).boundingBox();
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.max(0, box.y - 100));
      const before = await page.evaluate(() => scrollY);
      if (!(engine === webkit && phone)) {
        await page.mouse.move(box.x + box.width / 2, 400);
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(500);
        check((await page.evaluate(() => scrollY)) > before + 100, `${where}: the diagram traps the wheel`);
      }
      // A finger swipe over the diagram moves the page (only Chromium can send a real one).
      if (engine === chromium && phone) {
        const cdp = await context.newCDPSession(page);
        const y0 = await page.evaluate(() => scrollY);
        await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 500, yDistance: -300, gestureSourceType: 'touch' });
        await page.waitForTimeout(500);
        check((await page.evaluate(() => scrollY)) > y0 + 100, `${where}: the diagram traps a swipe`);
      }

      // A click on a box opens its detail where it can be seen, and Back still leaves the page.
      const length = await page.evaluate(() => history.length);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), Math.max(0, box.y - 20));
      await frame.locator('.react-flow__node .head').nth(1).click();
      await frame.locator('.detail h2').waitFor();
      const shown = await frame.locator('aside').boundingBox();
      check(shown && shown.y >= 0 && shown.y < (phone ? 844 : 900) - 100 && shown.height > 100, `${where}: detail out of sight`);
      check((await page.evaluate(() => history.length)) === length, `${where}: the diagram adds to the history`);
      if (shots && engine === chromium && (width === 1440 || phone)) await page.screenshot({ path: `${shots}/detail-${width}-${lang}.png` });
      await frame.locator('.tool.close').click();

      // Keyboard: every control takes focus and shows it.
      if (width === 1440 || phone) {
        await page.goto(base);
        const unmarked = [];
        const reached = new Set();
        for (let i = 0; i < 60; i++) {
          await page.keyboard.press(engine === webkit ? 'Alt+Tab' : 'Tab');
          const at = await page.evaluate(() => {
            const e = document.activeElement;
            if (!e || e === document.body || e.tagName === 'IFRAME') return null;
            return { name: e.id || e.className || e.tagName, outline: getComputedStyle(e).outlineStyle };
          });
          if (!at) continue;
          reached.add(at.name);
          if (at.outline === 'none') unmarked.push(at.name);
        }
        check(!unmarked.length, `${where}: no visible focus on ${unmarked}`);
        check(reached.size > 8, `${where}: keyboard reaches only ${[...reached]}`);
        await page.locator('#tab-cc').focus();
        await page.keyboard.press('ArrowRight');
        check(await page.locator('#way-codex').isVisible(), `${where}: install answers by keyboard`);
        await page.click(`[data-set=${lang === 'vi' ? 'en' : 'vi'}]`);
        check((await page.getAttribute('html', 'lang')) !== lang && page.url().includes('?lang='), `${where}: the switch`);
      }

      // Every link and picture of the page is there, and every link is relative or a full outside address.
      if (width === 1440) {
        const links = await page.evaluate(() => [...document.querySelectorAll('a[href], link[href]:not([rel=canonical]), script[src], img, iframe')].map((e) => e.getAttribute('href') ?? e.getAttribute('src') ?? e.dataset.src));
        check(!links.some((l) => l.startsWith('/')), `${where}: a link starts at the site root`);
        for (const l of new Set(links)) {
          if (/^(https:|data:|#)/.test(l)) continue;
          check((await page.request.get(new URL(l, base).href)).ok(), `${where}: broken ${l}`);
        }
      }
      check(!wrong.length, `${where}: ${wrong.slice(0, 3)}`);
      await context.close();
    }
  }

  // The video: not fetched before it is near, in the chosen language, stopped under reduced motion until asked for.
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN', reducedMotion });
    const page = await context.newPage();
    const where = `${engine.name()} video ${reducedMotion}`;
    const fetched = [];
    page.on('request', (r) => /\.mp4|poster-/.test(r.url()) && fetched.push(r.url()));
    await page.goto(base);
    await page.waitForTimeout(800);
    const video = page.locator('#video video');
    check(await page.locator('#video').isVisible(), `${where}: section`);
    check(!fetched.length && !(await video.getAttribute('src')), `${where}: fetched before it is near (${fetched})`);
    await video.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    check((await video.getAttribute('src')) === 'media/demo-vi.mp4' && (await video.getAttribute('poster')) === 'media/poster-vi.jpg', `${where}: by language`);
    const playing = () => video.evaluate((v) => !v.paused && v.currentTime > 0);
    check((await playing()) === (reducedMotion === 'no-preference'), `${where}: playing is ${await playing()}`);
    const button = page.locator('#video .play');
    if (await playing()) await button.click();
    check(await video.evaluate((v) => v.paused), `${where}: pause`);
    await button.click();
    await page.waitForTimeout(1200);
    check(await playing(), `${where}: play`);
    await page.click('[data-set=en]');
    await video.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    check((await video.getAttribute('src')) === 'media/demo-en.mp4' && (await video.getAttribute('poster')) === 'media/poster-en.jpg', `${where}: after the switch`);
    check((await playing()) === (reducedMotion === 'no-preference'), `${where}: after the switch playing is ${await playing()}`);
    await context.close();
  }

  // A short window: the decision's detail in the laid-flat diagram can still be read to its end.
  for (const [width, height] of [[1280, 720], [960, 540]]) {
    const context = await browser.newContext({ viewport: { width, height }, locale: 'en-US' });
    const page = await context.newPage();
    await page.goto(base);
    const frame = page.frameLocator('iframe[lang=en]');
    await frame.locator('.wire.main path.stroke').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(500);
    await frame.locator('.box.human .head').click();
    await frame.locator('.detail h2').waitFor();
    const last = frame.locator('.detail .body > :last-child');
    // Only the panel scrolls here: the page stays where the visitor left it.
    await frame.locator('aside').evaluate((a) => (a.scrollTop = a.scrollHeight));
    await page.waitForTimeout(300);
    const [end, panel] = [await last.boundingBox(), await frame.locator('aside').boundingBox()];
    check(end.y + end.height <= height + 1 && end.y + end.height <= panel.y + panel.height + 1, `${engine.name()} ${width}x${height}: the end of the embedded detail is out of reach`);
    await context.close();
  }
  await browser.close();
}

{
  // The published examples lead back to the examples of the landing page; nothing else does.
  const browser = await chromium.launch();
  const names = readdirSync('site/examples').filter((f) => f.endsWith('.html'));
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    for (const file of names) {
      const lang = file.slice(-7, -5);
      const where = `way back ${viewport.width} ${file}`;
      const page = await browser.newPage({ viewport, locale: lang === 'vi' ? 'en-US' : 'vi-VN' });
      await page.goto(`${base}examples/${file}`);
      await page.waitForSelector('.react-flow__node');
      const link = page.locator('a.way-back');
      check(await link.isVisible(), `${where}: not visible`);
      const covered = () =>
        page.evaluate(() => {
          const a = document.querySelector('.way-back').getBoundingClientRect();
          return ['.top', '.canvas', 'aside', '.search', '.page'].filter((s) => [...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().height && e.getBoundingClientRect().top < a.bottom - 1));
        });
      check(!(await covered()).length, `${where}: overlaps ${await covered()}`);
      await page.locator('.react-flow__node .head').nth(1).click();
      await page.waitForSelector('.detail h2');
      check(!(await covered()).length, `${where}: overlaps with a detail open ${await covered()}`);
      await link.click();
      await page.waitForURL((u) => u.pathname === '/process-flow/index.html' && u.hash === '#examples');
      await page.waitForTimeout(900);
      check((await page.getAttribute('html', 'lang')) === lang, `${where}: language`);
      const top = await page.evaluate(() => document.getElementById('examples').getBoundingClientRect().top);
      check(Math.abs(top) < 80, `${where}: the examples are ${Math.round(top)}px from the top`);
      await page.close();
    }
  }
  for (const file of readdirSync('site/demo')) check(!readFileSync(`site/demo/${file}`, 'utf8').includes('class="way-back"'), `${file}: the embedded diagram has a way back`);
  check(!readFileSync('skill/assets/page.html', 'utf8').includes('way-back'), 'the skill template has a way back');
  await browser.close();
}

// The zip that visitors get unpacks to process-flow/SKILL.md and makes a page.
const temp = mkdtempSync(join(tmpdir(), 'process-flow-zip-'));
writeFileSync(join(temp, 'process-flow.zip'), Buffer.from(await (await fetch(`${base}process-flow.zip`)).arrayBuffer()));
execFileSync('unzip', ['-q', 'process-flow.zip'], { cwd: temp });
for (const [tool, script] of [['node', 'flow.mjs'], ['python3', 'flow.py']]) {
  execFileSync(tool, [join(temp, 'process-flow/scripts', script), 'build', resolve('examples/leave.en.json'), '-o', join(temp, `${tool}.html`)]);
}
execFileSync('test', ['-f', join(temp, 'process-flow/SKILL.md')]);
server.close();
assert.deepEqual(problems, []);
console.log('all checks passed');
