// Both tools on the same good and bad examples: the same exit code, the same words, the same page.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
