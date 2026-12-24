// Makes the parts of site/ that come from the skill: the example pages, the two diagrams laid into the first
// screen, the preview pictures, the link-preview picture, the zip and the notices. The results are committed,
// so a visitor needs no build step. Needs Playwright's Chromium.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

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
  // A large process is shown in its narrow placing, so that the words can still be read.
  await page.setViewportSize(name === 'leave' ? { width: 760, height: 570 } : { width: 500, height: 375 });
  await page.goto(`file://${temp}/flat.html`);
  await page.waitForSelector('.wire.main path.stroke', { state: 'attached' });
  await page.addStyleTag({ content: 'body{background:#f5f8fe!important}.react-flow__attribution{display:none}' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `site/media/preview-${name}-${lang}.jpg`, type: 'jpeg', quality: 86 });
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

execFileSync('node', ['scripts/zip.mjs'], { stdio: 'inherit' });
copyFileSync('THIRD-PARTY-NOTICES.md', 'site/notices.txt');
