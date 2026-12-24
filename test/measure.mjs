// Counts line crossings and the length of the side lines, as drawn. node test/measure.mjs page.html ...
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch();
for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  for (const file of process.argv.slice(2)) {
    const page = await browser.newPage({ viewport });
    await page.goto(`file://${resolve(file)}`);
    await page.waitForSelector('.react-flow__node');
    await page.click('.react-flow__controls-fitview');
    await page.waitForTimeout(600);
    const wires = await page.$$eval('g.wire', (all) =>
      all.map((g) => ({ main: g.classList.contains('main'), points: [...g.querySelector('path.stroke').getAttribute('d').matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]) })),
    );
    // Every piece is upright or level. A rounded corner keeps its true corner as the middle point.
    const pieces = wires.flatMap((w, id) => w.points.slice(1).map((b, i) => ({ id, main: w.main, a: w.points[i], b })));
    const level = pieces.filter((p) => Math.abs(p.a[1] - p.b[1]) < 0.5 && Math.abs(p.a[0] - p.b[0]) > 0.5);
    const upright = pieces.filter((p) => Math.abs(p.a[0] - p.b[0]) < 0.5 && Math.abs(p.a[1] - p.b[1]) > 0.5);
    const inside = (v, a, b) => v > Math.min(a, b) + 1.5 && v < Math.max(a, b) - 1.5;
    const crossed = new Set();
    for (const v of upright) for (const h of level) if (v.id !== h.id && inside(v.a[0], h.a[0], h.b[0]) && inside(h.a[1], v.a[1], v.b[1])) crossed.add(`${Math.round(v.a[0])},${Math.round(h.a[1])}`);
    // The ink of the side lines: what two lines share counts once, and what lies on the normal path not at all.
    const ink = (list, along, across) => {
      const rows = new Map();
      for (const p of list) {
        const k = Math.round(p.a[across]);
        (rows.get(k) ?? rows.set(k, []).get(k)).push([Math.min(p.a[along], p.b[along]), Math.max(p.a[along], p.b[along]), p.main]);
      }
      let sum = 0;
      for (const row of rows.values()) {
        const union = (spans) => spans.sort((a, b) => a[0] - b[0]).reduce(([total, end], [from, to]) => [total + Math.max(0, to - Math.max(from, end)), Math.max(end, to)], [0, -Infinity])[0];
        sum += union([...row]) - union(row.filter((s) => s[2]));
      }
      return sum;
    };
    console.log(device, file.split('/').pop(), 'crossings', crossed.size, 'side-length', Math.round(ink(level, 0, 1) + ink(upright, 1, 0)));
    await page.close();
  }
}
await browser.close();
