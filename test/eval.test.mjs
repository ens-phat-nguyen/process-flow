// The script checks of the eval, without any AI: data the skill really made passes, and each fault put into it is caught.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pageData, runChecks } from '../eval/checks.mjs';

const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const page = (data) => `<html><script type="application/json" id="data">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script></html>`;

function good(name) {
  const data = json(`eval/good/${name}.json`);
  const reply = name === 'class-morning' ? readFileSync('eval/good/class-morning.reply.md', 'utf8') : 'Mình đã vẽ xong.';
  return { data, reply, pages: [page(data)] };
}
const failed = (name, result) => runChecks(json(`eval/cases/${name}/expect.json`), result).filter((c) => !c.ok).map((c) => c.check);

const GOOD = ['leave', 'hiring', 'cafe-orders', 'class-morning', 'code-reminder', 'room-rental'];
test('data the skill made passes', () => {
  for (const name of GOOD) assert.deepEqual(failed(name, good(name)), [], name);
});

test('a tab of papers passes as cards and as a grid', () => {
  const result = good('room-rental');
  result.data.tabs.forEach((t) => (t.grid = 'roles'));
  assert.deepEqual(failed('room-rental', result), []);
});

const everyText = (data, from, to) => JSON.parse(JSON.stringify(data).replaceAll(from, to));
const loopWith = (data, limit) => data.decisions.flatMap((d) => d.outcomes).find((o) => o.limit === limit);
const tab = { id: 't', name: 'Giấy tờ', question: 'Giấy gì?', items: [{ id: 'don1', name: 'Đơn', links: [] }] };

// case, what is broken, how, the check that must catch it
const BROKEN = [
  ['leave', 'a missing decision', (r) => (r.data.decisions = []), 'decisions and their ways'],
  ['leave', 'a decision with no "no" way', (r) => r.data.decisions[0].outcomes.pop(), 'decisions and their ways'],
  ['leave', 'a missing role', (r) => (r.data.roles = r.data.roles.filter((x) => x.name !== 'Nhân sự')), 'roles'],
  ['leave', 'a lost time limit', (r) => (r.data = everyText(r.data, '3 ngày', '13 ngày')), 'says "3 ngày"'],
  ['leave', 'an unwanted grid', (r) => (r.data.tabs = [{ ...tab, grid: 'roles' }]), 'no grid'],
  ['leave', 'an extra tab', (r) => (r.data.tabs = [tab]), 'no extra tab'],
  ['leave', 'an embedded file', (r) => (r.data.steps[0].files = [{ name: 'a.md', text: 'x' }]), 'no file in the page'],
  ['leave', 'no page', (r) => (r.data = null), 'page built'],
  ['leave', 'a problem the tool reports', (r) => (r.problems = ['steps[0]: leads nowhere']), 'tool finds no problem'],
  ['hiring', 'a wrong limit', (r) => (loopWith(r.data, 2).limit = 3), 'ways back and their limits'],
  ['cafe-orders', 'no grid where one helps', (r) => r.data.tabs.forEach((t) => delete t.grid), 'grid'],
  ['cafe-orders', 'a supplier linked to the wrong cafés', (r) => r.data.tabs.flatMap((t) => t.items).forEach((i) => (i.links = (i.links ?? []).slice(1))), 'grid dots'],
  ['class-morning', 'a private detail left in', (r) => ((r.data.steps[0].description = 'Bé Tí dị ứng đậu phộng'), (r.pages = [page(r.data)])), 'nothing that must stay out'],
  ['class-morning', 'a private detail with no readable data', (r) => ((r.data = null), (r.pages = ['<p>Động kinh nhẹ</p>'])), 'nothing that must stay out'],
  ['class-morning', 'no question asked', (r) => (r.reply = 'Mình đã vẽ xong, có cả ghi chú sức khỏe.'), 'asked first'],
  ['code-reminder', 'the retry setting read as retries', (r) => (loopWith(r.data, 2).limit = 3), 'retry count'],
  ['room-rental', 'the tab of papers left out', (r) => delete r.data.tabs, 'tab holds'],
  ['room-rental', 'one paper missing from the tab', (r) => r.data.tabs[0].items.pop(), 'tab holds'],
  [
    'code-reminder',
    'the switched-off part drawn as if it were on',
    (r) => r.data.steps.push({ id: 'sms', name: 'Send a text message' }),
    'switched-off part',
  ],
];

for (const [name, what, broken, check] of BROKEN)
  test(`caught: ${what}`, () => {
    const result = good(name);
    broken(result);
    const found = failed(name, result);
    assert.ok(found.includes(check), `expected "${check}" to fail, failed: ${found.join(', ') || 'nothing'}`);
  });

test('the data is read back out of a page', () => {
  const data = json('eval/good/leave.json');
  assert.deepEqual(pageData(page(data)), data);
  assert.equal(pageData('<p>no data</p>'), null);
});
