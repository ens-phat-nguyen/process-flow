// Both tools on the same good and bad examples: the same exit code, the same words, the same page.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const out = 'test/out/tool';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
execFileSync('node', ['test/cases/make.mjs']);
const hiring = () => JSON.parse(readFileSync('test/cases/good-hiring.json', 'utf8'));
const step = (d, id) => d.steps.find((s) => s.id === id);
const thing = (id, links) => ({ id, name: id, links });
const tab = (id, items) => ({ id, name: `Thẻ ${id}`, question: 'Cái gì?', items });

// Each bad case: how the good data is broken, and what the message must say.
const bad = {
  'missing-step': [(d) => (d.steps = d.steps.filter((s) => s.id !== 'goi')), /steps\[1\]|connections\[2\]\.to: "Lọc hồ sơ" leads to "goi"/],
  'no-outcome': [(d) => (d.decisions[0].outcomes = []), /decisions\[0\]\.outcomes: the decision "Có tuyển người này không\?" needs at least two/],
  unreachable: [(d) => (d.steps.push({ id: 'lac', name: 'Bước lạc' }), d.connections.push({ from: 'lac', to: 'xong' })), /"Bước lạc" cannot be reached/],
  'dead-end': [(d) => (d.connections = d.connections.filter((c) => c.from !== 'don')), /"Đón người mới" leads nowhere/],
  'bad-role': [(d) => (step(d, 'tin').role = 'ceo'), /steps\[0\]\.role: "ceo" is not the id of a role/],
  'unknown-field': [(d) => (step(d, 'tin').rule = 'x'), /steps\[0\]: "rule" is not a field here/],
  placeholder: [(d) => (step(d, 'tin').timeLimit = 'Chưa rõ'), /steps\[0\]\.timeLimit: "Chưa rõ" is a placeholder/],
  'code-shown': [(d) => ((step(d, 'tin').id = 'step_1'), (d.connections[0].to = 'step_1'), (d.connections[1].from = 'step_1'), (step(d, 'loc').description = 'Sau step_1 thì lọc.')), /shows the internal code "step_1"/],
  'unmarked-loop': [(d) => delete d.decisions[0].outcomes[1].loop && delete d.decisions[0].outcomes[1].limit, /Mark it with "loop": true/],
  trapped: [(d) => ((d.connections = d.connections.map((c) => (c.from === 'don' ? { from: 'don', to: 'moi', loop: true } : c))), (d.ends = d.ends.filter((e) => e.id !== 'xong'))), /no end can be reached/],
  'wrong-types': [(d) => ((d.version = '1'), (d.lang = 'fr'), (step(d, 'tin').inputs = 'x'), (step(d, 'loc').needsPerson = 'yes'), (d.decisions[0].outcomes[1].limit = 1.5)), /version: must be 1/],
  'no-ends': [(d) => (d.ends = []), /ends: is missing/],
  empty: [(d) => Object.keys(d).forEach((k) => delete d[k]), /lang: must be/],
  'bad-deciders': [(d) => ((d.decisions[0].decider = ['tp', 'ceo', 'tp', 3]), (step(d, 'tin').role = []), (d.stages[1].lead = ['tp'])), /role: is an empty list[\s\S]*decider\[1\]: "ceo" is not the id of a role[\s\S]*decider\[2\]: "tp" is named twice[\s\S]*decider\[3\]: must be the id of a role, in quotes, or a list of ids[\s\S]*lead: must be the id of a role, in quotes\./],
  'tabs-many': [(d) => (d.tabs = [1, 2, 3, 4, 5].map((n) => tab(`t${n}`, [thing(`x${n}`, ['tin'])]))), /there are 5 tabs; at most 4/],
  'tabs-empty': [(d) => (d.tabs = [tab('t', [])]), /tabs\[0\]\.items: this tab has no items/],
  'tabs-unknown-link': [(d) => (d.tabs = [tab('t', [thing('may', ['khong'])])]), /tabs\[0\]\.items\[0\]\.links\[0\]: there is nothing called "khong"/],
  'tabs-unlinked': [(d) => (d.tabs = [tab('t', [thing('may', ['tin']), thing('kho', [])])]), /"kho" is linked to nothing/],
  'tabs-end': [(d) => (d.tabs = [tab('t', [thing('may', ['xong'])])]), /is a start or an end/],
  'tabs-same': [(d) => (d.tabs = [tab('t', [thing('may', ['kho']), thing('kho', ['tin'])])]), /are on the same tab/],
  'tabs-types': [(d) => (d.tabs = [{ ...tab('t', [{ id: 'may', name: 'may', links: 'tin', facts: { Giá: '1' } }]), icon: 'robot', name: 'Con người', color: 'red' }, { id: 'u', name: 'x'.repeat(31), items: [{ id: 'tin', name: 'y', facts: [{ label: 'a', text: 2 }], links: [3] }] }]), /"color" is not a field here[\s\S]*already has the tab[\s\S]*icon: must be one of[\s\S]*facts: must be a list like[\s\S]*links: must be a list of ids[\s\S]*"question" is missing[\s\S]*30 characters[\s\S]*text: must be a text[\s\S]*links\[0\]: must be a text/],
};
// Ways that start together, on the upload case and the contract case.
const together = (file) => JSON.parse(readFileSync(`test/cases/${file}.json`, 'utf8'));
const badTogether = {
  'wait-unreached': [(d) => (d.connections.find((c) => c.from === 'ls1').to = 'huy'), /"Ký hợp đồng" waits for all, but the way that starts at "Kiểm tra điều khoản" can never reach it|one way/],
  'wait-nothing': [(d) => (d.steps.find((s) => s.id === 'gui').waitsForAll = true), /"Gửi đi kiểm tra" has "waitsForAll", but no ways that start together lead to it/],
  'shared-box': [(d) => delete d.steps.find((s) => s.id === 'ky').waitsForAll, /"Ký hợp đồng" is reached from two ways that start together at "Gửi đi kiểm tra"/],
  'one-in-list': [(d) => (d.connections.find((c) => c.from === 'gui').to = ['tc1']), /a list means these ways all start at the same time/],
  'twice-in-list': [(d) => (d.connections.find((c) => c.from === 'gui').to = ['tc1', 'tc1']), /"tc1" is named twice/],
  'other-way-out': [(d) => d.connections.push({ from: 'gui', to: 'huy' }), /starts ways together, so it can have no other way out/],
  'empty-way': [(d) => (d.connections.find((c) => c.from === 'gui').to = ['tc1', 'ky']), /one way leads straight to it with no step of its own|cannot be reached/],
  'into-the-middle': [(d) => d.decisions.push({ id: 'x', name: 'Cần gửi không?', outcomes: [{ label: 'Có', to: 'gui' }, { label: 'Không', to: 'ls1' }] }) && (d.connections.find((c) => c.from === 'soan').to = 'x'), /something outside those ways also leads to it/],
  'bad-kind': [(d) => (d.roles[0].kind = 'robot'), /roles\[0\]\.kind: must be one of: person, service, agent/],
  'bad-wait-type': [(d) => (d.steps[0].waitsForAll = 'yes'), /waitsForAll: must be true or false/],
};

const badText = {
  'syntax-comma': ['{\n  "lang": "vi",\n  "title": "a",\n}', /line 4, column 1: expected a key in double quotes/],
  'syntax-quote': ['{"title": "nói "xin chào""}', /line 1, column 17: expected , or }/],
  'syntax-cut': ['{"title": "a", "steps": [{"id": "x"', /expected , or }/],
  'syntax-comment': ['// data\n{}', /line 1, column 1: expected a value/],
  'syntax-viet': ['{"tên": "đ", x}', /line 1, column 14/],
  list: ['[]', /must hold one object/],
};

const run = (tool, args) => {
  const [cmd, script] = tool === 'node' ? ['node', 'skill/scripts/flow.mjs'] : ['python3', 'skill/scripts/flow.py'];
  const r = spawnSync(cmd, [script, ...args], { encoding: 'utf8' });
  return { code: r.status, text: r.stdout + r.stderr };
};
const both = (args, file) => {
  const a = run('node', args);
  const page = a.code === 0 && file ? readFileSync(file) : undefined;
  const b = run('python', args);
  assert.deepEqual(b, a, `the two tools differ on ${args.join(' ')}`);
  if (page) assert.ok(page.equals(readFileSync(file)), `the two pages differ: ${file}`);
  return a;
};

test('good data: the same page from both', () => {
  const good = readdirSync('test/cases').filter((f) => f.startsWith('good-'));
  assert.ok(good.length >= 4);
  for (const f of good) {
    assert.equal(both(['check', `test/cases/${f}`]).text, 'OK: no problems.\n', f);
    const page = `${out}/${f.replace('.json', '.html')}`;
    assert.equal(both(['build', `test/cases/${f}`, '-o', page], page).code, 0);
    // The data comes back out of the page as it went in.
    const data = `${out}/${f}`;
    assert.equal(both(['extract', page, '-o', data], data).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(data, 'utf8')), JSON.parse(readFileSync(`test/cases/${f}`, 'utf8')));
  }
});

test('text that tries to end the script element stays data', () => {
  const d = hiring();
  d.title = 'A </title></script><script>window.hacked=1</script><!--<script> $& $1';
  writeFileSync(`${out}/nasty.json`, '\uFEFF' + JSON.stringify(d, null, 1).replace(/\n/g, '\r\n'));
  const page = `${out}/nasty.html`;
  assert.equal(both(['build', `${out}/nasty.json`, '-o', page], page).code, 0);
  const html = readFileSync(page, 'utf8');
  assert.ok(!html.includes('<script>window.hacked'));
  assert.ok(html.includes('<title>A &#60;/title&#62;'));
});

test('bad data: the same words from both, with the place and the fix', () => {
  for (const [name, [breakIt, expected]] of Object.entries(bad)) {
    const d = hiring();
    breakIt(d);
    writeFileSync(`${out}/${name}.json`, JSON.stringify(d, null, 1));
    const r = both(['build', `${out}/${name}.json`, '-o', `${out}/${name}.html`]);
    assert.equal(r.code, 1, `${name}: ${r.text}`);
    assert.match(r.text, expected, name);
  }
  for (const [name, [breakIt, expected]] of Object.entries(badTogether)) {
    const d = together('good-together-stages');
    breakIt(d);
    writeFileSync(`${out}/${name}.json`, JSON.stringify(d, null, 1));
    const r = both(['check', `${out}/${name}.json`]);
    assert.equal(r.code, 1, `${name}: ${r.text}`);
    assert.match(r.text, expected, name);
  }
  for (const [name, [text, expected]] of Object.entries(badText)) {
    writeFileSync(`${out}/${name}.json`, text);
    const r = both(['check', `${out}/${name}.json`]);
    assert.equal(r.code, 1, name);
    assert.match(r.text, expected, name);
  }
});

test('the version number is one, everywhere it is written', () => {
  const read = (f) => readFileSync(f, 'utf8');
  const version = /^  version: "([^"]+)"/m.exec(read('skill/SKILL.md'))[1];
  assert.equal(both(['--version']).text, `${version}\n`);
  assert.ok(read('skill/assets/page.html').includes(`<meta name="generator" content="process-flow ${version}">`), 'run: npm run build');
  assert.deepEqual([...read('site/index.html').matchAll(/<span class="number">([^<]*)/g)].map((m) => m[1]), [version, version], 'run: npm run site');
  assert.equal(/^## (\S+)/m.exec(read('CHANGELOG.md'))[1], version);
  assert.equal(read('site/changes.txt'), read('CHANGELOG.md'), 'run: npm run site');
  // The Vietnamese list has the same versions, on the same days.
  const headings = (f) => read(f).match(/^## .*/gm);
  assert.deepEqual(headings('CHANGELOG.vi.md'), headings('CHANGELOG.md'));
  assert.equal(read('site/changes.vi.txt'), `\uFEFF${read('CHANGELOG.vi.md')}`, 'run: npm run site');
});

test('wrong use', () => {
  assert.equal(both([]).code, 2);
  assert.equal(both(['check', 'no-such-file']).code, 2);
  writeFileSync(`${out}/plain.html`, '<p>x</p>');
  assert.equal(both(['extract', `${out}/plain.html`]).code, 1);
});

// ---------- grids ----------
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const data = (page) => JSON.parse(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/.exec(readFileSync(page, 'utf8'))[1]);

test('a grid is never chosen by the tool, and a thin one is called thin', () => {
  for (const name of ['good-grid', 'good-grid-steps', 'good-grid-stages', 'good-grid-tab']) assert.equal(both(['check', `test/cases/${name}.json`]).text, 'OK: no problems.\n', name);
  for (const name of ['thin-one-each', 'thin-two-columns', 'thin-three-rows']) {
    const r = both(['build', `test/cases/${name}.json`, '-o', `${out}/${name}.html`], `${out}/${name}.html`);
    assert.equal(r.code, 0, name);
    assert.match(r.text, /the grid of "Machines" is nearly empty/, name);
    assert.equal(data(`${out}/${name}.html`).tabs[0].grid, 'roles', `${name}: what was asked for stays`);
  }
  // No "grid" in the data: none in the page, whatever the links look like.
  const d = json('test/cases/good-grid.json');
  delete d.tabs[0].grid;
  writeFileSync(`${out}/cards.json`, JSON.stringify(d));
  assert.equal(both(['check', `${out}/cards.json`]).text, 'OK: no problems.\n');
  for (const [name, grid, expected] of [
    ['grid-unknown', 'people', /tabs\[0\]\.grid: must be what the columns are/],
    ['grid-itself', 'machines', /must be what the columns are/],
    ['grid-empty', 'stages', /the grid would be empty/],
  ]) {
    const e = json('test/cases/good-grid.json');
    e.tabs[0].grid = grid;
    if (name === 'grid-empty') e.tabs[0].items = e.tabs[0].items.map((i) => ({ ...i, links: ['an'] }));
    writeFileSync(`${out}/${name}.json`, JSON.stringify(e));
    const r = both(['check', `${out}/${name}.json`]);
    assert.equal(r.code, 1, `${name}: ${r.text}`);
    assert.match(r.text, expected, name);
  }
});

// ---------- files ----------
const shop = (folder, files, more = {}) => {
  mkdirSync(`${out}/${folder}`, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(`${out}/${folder}/${name}`, text);
  const d = {
    version: 1,
    lang: 'en',
    title: 'Shop',
    starts: [{ id: 's', name: 'Morning' }],
    steps: [{ id: 'a', name: 'Open', files: Object.keys(files), ...more }],
    ends: [{ id: 'e', name: 'Open now' }],
    connections: [{ from: 's', to: 'a' }, { from: 'a', to: 'e' }],
  };
  writeFileSync(`${out}/${folder}/shop.json`, JSON.stringify(d));
  return `${out}/${folder}`;
};

test('the text of a file goes into the page as it is, and comes back out', () => {
  const page = `${out}/files.html`;
  const r = both(['build', 'test/cases/files-shop.json', '-o', page], page);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /Files in the page: files\/open\/checklist\.md, files\/close\/notes\.txt\. Tell the person\./);
  const [a, b] = data(page).steps;
  assert.equal(a.files[0].text, readFileSync('test/cases/files/open/checklist.md', 'utf8'));
  assert.equal(a.files[0].name, 'checklist.md');
  assert.match(a.files[0].copied, /^\d{4}-\d\d-\d\d$/);
  assert.equal(b.files[0].from, 'files/close/notes.txt');
  assert.ok(!readFileSync(page, 'utf8').includes('<script>window.hacked'));

  // The file is gone: the page still holds it, extract gives it back, and the page can be built again.
  const dir = shop('gone', { 'list.md': '# One\nfirst words\n' });
  const made = `${dir}/shop.html`;
  assert.equal(both(['build', `${dir}/shop.json`], made).code, 0);
  writeFileSync(`${dir}/list.md`, '# Two\nsecond words\n');
  assert.equal(both(['build', `${dir}/shop.json`], made).code, 0);
  assert.equal(data(made).steps[0].files[0].text, '# One\nfirst words\n', 'copied again without being asked');
  assert.equal(both(['build', `${dir}/shop.json`, '--refresh'], made).code, 0);
  assert.equal(data(made).steps[0].files[0].text, '# Two\nsecond words\n');
  rmSync(`${dir}/list.md`);
  assert.equal(both(['build', `${dir}/shop.json`], made).code, 0, 'the copy in the page is enough');
  assert.equal(both(['extract', made, '-o', `${dir}/back.json`], `${dir}/back.json`).code, 0);
  assert.equal(readFileSync(`${dir}/back-files/1-list.md`, 'utf8'), '# Two\nsecond words\n');
  assert.equal(both(['build', `${dir}/back.json`, '-o', `${dir}/again.html`], `${dir}/again.html`).code, 0);
  assert.deepEqual(data(`${dir}/again.html`).steps[0].files, data(made).steps[0].files);
});

test('a path that says something about the computer is not kept', () => {
  const dir = shop('outside', { 'plan.md': 'Plan\n' });
  const d = json(`${dir}/shop.json`);
  d.steps[0].files = [resolve(`${dir}/plan.md`), { file: 'plan.md', name: 'short.md', partial: true }];
  writeFileSync(`${dir}/shop.json`, JSON.stringify(d));
  assert.equal(both(['build', `${dir}/shop.json`], `${dir}/shop.html`).code, 0);
  assert.ok(!readFileSync(`${dir}/shop.html`, 'utf8').includes(resolve(dir)));
  const [full, part] = data(`${dir}/shop.html`).steps[0].files;
  assert.equal(full.from, undefined);
  assert.equal(part.partial, true);
  assert.equal(part.from, undefined);
});

test('a file that is missing, too large or not text stops the build', () => {
  for (const [name, content, expected] of [
    ['missing', null, /there is no file "x\.md"/],
    ['large', 'a'.repeat(200 * 1024 + 1), /is 201 KB; one file may be 200 KB at most/],
    ['binary', Buffer.from([0x50, 0x4b, 3, 4, 0, 0]), /is not a text file/],
    ['latin', Buffer.from([0x63, 0x61, 0x66, 0xe9]), /is not a text file/],
    ['pdf', '%PDF-1.7\n', /is not a text file/],
  ]) {
    const dir = shop(`bad-${name}`, { 'x.md': content ?? '' });
    if (content === null) rmSync(`${dir}/x.md`);
    const r = both(['build', `${dir}/shop.json`]);
    assert.equal(r.code, 1, `${name}: ${r.text}`);
    assert.match(r.text, expected, name);
    assert.ok(!existsSync(`${dir}/shop.html`), name);
  }
  const dir = shop('total', Object.fromEntries([1, 2, 3, 4].map((n) => [`${n}.txt`, 'b'.repeat(190 * 1024)])));
  assert.match(both(['build', `${dir}/shop.json`]).text, /a page may hold 600 KB/);
});

// The secrets here are made up, and put together only now so that no scanner takes this file for one.
const secrets = [
  ['a password or secret', `Wifi password: ${'Sunny'}Day42`, 'SunnyDay42'],
  ['a password or secret', `Mật khẩu két: ${'hoa'}mai2024`, 'hoamai2024'],
  ['a key or token', `key ${'sk'}-${'a1B2'.repeat(6)}`, 'a1B2a1B2'],
  ['a private key', `-----BEGIN ${'PRIVATE'} KEY-----`, 'BEGIN'],
  ['an address with a password in it', `postgres://admin:${'pa55'}word@db.example.com/shop`, 'pa55word'],
  ['a private system address', 'Open http://192.168.1.20/till', '192.168.1.20'],
  ['a private system address', 'Ledger at https://books.shop.internal/day', 'books.shop.internal'],
  ['an email address', 'Ask lan.tran@shop-mail.vn about it', 'lan.tran'],
  ['a phone number', 'Call 0912 345 678', '0912'],
  ['a phone number', 'Call +84 912 345 678', '345 678'],
  ['a bank or card number', `Card ${'4111 1111'} 1111 1111`, '4111'],
  ['a bank or card number', `STK: ${'00123'}45678`, '0012345678'],
  ['an identity number', `CCCD ${'0792'}03001234`, '079203001234'],
];
const harmless = [
  'Keep the fridge below 5 degrees. Count to 100 before 09:00 on 24/12/2026.',
  'Never share your password with anyone. The password is sent by the manager.',
  'token: <your token>   password: ********   api_key: ${API_KEY}',
  'Write to hello@example.com. Version 1.2.0, order 2026-000123, price 1.250.000 đ.',
  'Name: ______   Phone: ______   Account: ______',
].join('\n');

test('sensitive data stops the build, and a yes covers only what was asked', () => {
  const dir = shop('clean', { 'a.md': harmless });
  assert.equal(both(['build', `${dir}/shop.json`], `${dir}/shop.html`).code, 0, both(['check', `${dir}/shop.json`]).text);
  for (const [i, [kind, line, value]] of secrets.entries()) {
    const d = shop(`secret-${i}`, { 's.md': `# Title\n\n${line}\n` });
    const r = both(['build', `${d}/shop.json`]);
    assert.equal(r.code, 3, `${line}: ${r.text}`);
    assert.match(r.text, new RegExp(`1\\. s\\.md, line 3: ${kind} \\[code [0-9a-f]{8}\\]\n`), `${line}: ${r.text}`);
    assert.ok(!r.text.includes(value), `${line}: the message repeats it`);
    assert.ok(!existsSync(`${d}/shop.html`));
  }
  const two = shop('two', { 'p.md': `Call 0912 345 678\nWifi password: ${'Sunny'}Day42\nagain 0912 345 678\n` });
  const first = both(['build', `${two}/shop.json`]);
  assert.match(first.text, /p\.md, line 1, 3: a phone number/);
  const [phone, password] = [...first.text.matchAll(/code ([0-9a-f]{8})/g)].map((m) => m[1]);
  const half = both(['build', `${two}/shop.json`, `--allow=${phone}`]);
  assert.equal(half.code, 3);
  assert.ok(half.text.includes(password) && !half.text.includes(phone));
  const page = `${two}/shop.html`;
  assert.equal(both(['build', `${two}/shop.json`, `--allow=${phone},${password}`], page).code, 0);
  // Remembered for this page; a new value in the file asks again.
  assert.equal(both(['build', `${two}/shop.json`], page).code, 0);
  writeFileSync(`${two}/p.md`, 'Call 0987 654 321\n');
  assert.equal(both(['build', `${two}/shop.json`, '--refresh']).code, 3);
  assert.equal(both(['extract', page, '-o', `${two}/back.json`]).code, 0);
  assert.equal(both(['build', `${two}/back.json`, '-o', `${two}/again.html`], `${two}/again.html`).code, 0);
});
