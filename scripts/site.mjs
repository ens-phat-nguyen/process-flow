// Makes the parts of site/ that come from the skill: the example pages, the two diagrams laid into the first
// screen, the preview pictures, the link-preview picture, the zip and the notices. The results are committed,
// so a visitor needs no build step. Needs Playwright's Chromium.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

/** A strip of its own above the page: it covers nothing. */
function withWayBack(html, lang) {
  const words = lang === 'vi' ? 'Về trang process-flow, xem ví dụ khác' : 'Back to process-flow and the other examples';
  const style = '<style>body{display:flex;flex-direction:column;height:100%}#root{flex:1;min-height:0;height:auto}.way-back{flex:none;display:flex;align-items:center;justify-content:center;gap:8px;height:40px;background:#14171c;color:#fff;font:600 14px/1.2 var(--font);text-decoration:none;padding:0 12px;text-align:center}.way-back:hover{text-decoration:underline}.way-back:focus-visible{outline:3px solid #0f41ff;outline-offset:-5px}@media(max-width:760px){aside{top:40px!important}}</style>';
  const link = `<a class="way-back" href="../index.html?lang=${lang}#examples"><span aria-hidden="true">←</span>${words}</a>`;
  // Put in by position: the page's own script holds texts that look like these tags.
  const head = html.indexOf('</head>');
  const root = html.indexOf('<div id="root"></div>');
  return html.slice(0, head) + style + html.slice(head, root) + link + html.slice(root);
}

const temp = mkdtempSync(`${tmpdir()}/process-flow-site-`);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 760, height: 570 }, deviceScaleFactor: 1.5 });
for (const file of readdirSync('examples').filter((f) => f.endsWith('.json')).sort()) {
  const [name, lang] = file.split('.');
  const out = `site/examples/${name}-${lang}.html`;
  execFileSync('node', ['skill/scripts/flow.mjs', 'build', `examples/${file}`, '-o', out]);
  await page.goto(`file://${resolve(out)}`);
  await page.waitForSelector('.wire.main path.stroke', { state: 'attached' });
  await page.waitForTimeout(600);
  // The preview is the drawing alone, from its top, as large as its width allows.
  const flat = readFileSync(out, 'utf8').replace(/^(<!doctype html>\n<html lang="\w+")/, '$1 data-embed');
  writeFileSync(`${temp}/flat.html`, flat);
  // Hiring has no card on the landing page: its page stays for the links people already have.
  const picture = `site/media/preview-${name}-${lang}.jpg`;
  const shoot = (options) => page.screenshot({ path: picture, type: 'jpeg', quality: 86, ...options });
  const open = async (url, width, height) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await page.addStyleTag({ content: 'body{background:#f5f8fe!important}.react-flow__attribution{display:none}' });
    await page.waitForTimeout(600);
  };
  if (name === 'hiring') {
    // No picture to take.
  } else if (name === 'purchase') {
    // The whole of the large process, so that its size is seen at a glance: its two halves side by side.
    await open(`file://${temp}/flat.html`, 1600, 3200);
    await page.waitForSelector('.wire.main path.stroke', { state: 'attached' });
    // Drawn heavier, or boxes and lines vanish at this size.
    await page.addStyleTag({ content: '.react-flow__node .box{background:#c3cde6!important;border:5px solid #4a4f58!important}.react-flow__node .box.human{background:#9a4a06!important;border-color:#9a4a06!important}.react-flow__node .box.big{background:#e3e8f4!important;border-color:#9aa1ab!important}.wire path.stroke{stroke:#23272e!important;stroke-width:6px!important}' });
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.react-flow__node')].map((n) => n.getBoundingClientRect().toJSON()));
    const left = Math.min(...boxes.map((r) => r.left)) - 20;
    const top = Math.min(...boxes.map((r) => r.top)) - 20;
    const width = Math.max(...boxes.map((r) => r.right)) + 20 - left;
    const height = Math.max(...boxes.map((r) => r.bottom)) + 20 - top;
    // Cut where no box is, as near the middle as there is such a place.
    let end = top;
    let cut = top + height;
    for (const r of boxes.sort((a, b) => a.top - b.top)) {
      const gap = (end + r.top) / 2;
      if (r.top > end && end > top && Math.abs(gap - top - height / 2) < Math.abs(cut - top - height / 2)) cut = gap;
      end = Math.max(end, r.bottom);
    }
    const whole = await page.screenshot({ type: 'jpeg', quality: 92 });
    const tall = Math.max(cut - top, top + height - cut);
    const scale = Math.min(750 / (2 * width), 560 / tall);
    const half = (from, to) => `<div style="width:${width * scale}px;height:${(to - from) * scale}px;overflow:hidden"><img style="display:block;width:${1600 * scale}px;margin:${-from * scale}px 0 0 ${-left * scale}px" src="data:image/jpeg;base64,${whole.toString('base64')}"></div>`;
    await page.setViewportSize({ width: 760, height: 570 });
    await page.setContent(`<body style="margin:0;height:570px;background:#f5f8fe;display:flex;justify-content:center;align-items:center"><div style="display:flex;align-items:flex-start;gap:10px">${half(top, cut)}${half(cut, top + height)}</div>`);
    await shoot();
  } else if (name === 'restaurant') {
    // An example with tabs of its own is shown by one of them, with the row of tabs above it.
    await open(`file://${resolve(out)}#t2`, 540, 405);
    await page.waitForSelector('.things');
    await shoot();
  } else if (name === 'bakery') {
    // The grid alone, close enough to read, with every column whole.
    await open(`file://${resolve(out)}#t1`, 800, 600);
    const box = await page.locator('.grid table, table.grid, .grid').first().boundingBox();
    const width = Math.ceil(box.width) + 24;
    await shoot({ clip: { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width, height: Math.round((width * 3) / 4) } });
  } else {
    // Close up: a narrow window, so that the words in the boxes can be read.
    await open(`file://${temp}/flat.html`, ...(name === 'leave' ? [500, 375] : [440, 330]));
    await page.waitForSelector('.wire.main path.stroke', { state: 'attached' });
    await shoot();
  }
  // Only the examples published here lead back to the landing page; the pages people make do not.
  writeFileSync(out, withWayBack(readFileSync(out, 'utf8'), lang));
  if (name === 'leave') {
    writeFileSync(`site/demo/leave-${lang}.html`, flat);
  }
}

// The picture shown when the address is shared.
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.goto(`file://${resolve('site/index.html')}?lang=en`);
await card.addStyleTag({ content: '.bar,.typed-in,.actions,.skip,.came-out figcaption{display:none!important}.hero{grid-template-columns:580px 440px!important;gap:60px!important;padding-top:0!important}main{padding:50px 60px!important;max-width:none!important}.intro{display:block!important;grid-column:1!important;align-self:start!important;margin:0!important;padding-top:100px}h1{font-size:64px!important}.lead{margin-top:24px!important}.came-out{grid-column:2!important;grid-row:1!important}' });
await card.waitForTimeout(1500);
await card.screenshot({ path: 'site/media/og.png' });
await browser.close();
rmSync(temp, { recursive: true, force: true });

// The number beside the download, and the list of changes it links to.
const version = /^  version: "([^"]+)"/m.exec(readFileSync('skill/SKILL.md', 'utf8'))[1];
writeFileSync('site/index.html', readFileSync('site/index.html', 'utf8').replace(/(<span class="number">)[^<]*/g, `$1${version}`));
copyFileSync('CHANGELOG.md', 'site/changes.txt');
// The mark at the start makes a browser read the accents right even when it is told nothing else.
writeFileSync('site/changes.vi.txt', '\uFEFF' + readFileSync('CHANGELOG.vi.md', 'utf8'));
execFileSync('node', ['scripts/zip.mjs'], { stdio: 'inherit' });
copyFileSync('THIRD-PARTY-NOTICES.md', 'site/notices.txt');
copyFileSync('LICENSE', 'site/license.txt');
