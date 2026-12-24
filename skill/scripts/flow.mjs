#!/usr/bin/env node
// Checks the data of a process and writes the page. No packages. flow.py does exactly the same.
//   node flow.mjs check data.json
//   node flow.mjs build data.json [-o page.html]
//   node flow.mjs extract page.html [-o data.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SLOT = '<script type="application/json" id="data">';
const END = '</' + 'script>';
const ID = /^[A-Za-z][A-Za-z0-9_-]*$/;
const PLACEHOLDERS = ['chưa rõ', 'không rõ', 'chưa biết', 'không biết', 'unknown', 'not known', 'n/a', 'tbd', 'todo', '?', '...', '…'];
const KEYS = {
  top: ['version', 'lang', 'title', 'summary', 'roles', 'stages', 'starts', 'steps', 'decisions', 'ends', 'connections', 'tabs'],
  roles: ['id', 'name', 'about'],
  stages: ['name', 'about', 'lead'],
  starts: ['id', 'name', 'description'],
  steps: ['id', 'name', 'role', 'stage', 'description', 'inputs', 'outputs', 'tools', 'rules', 'timeLimit', 'needsPerson', 'mayAsk'],
  decisions: ['id', 'name', 'decider', 'stage', 'description', 'inputs', 'outputs', 'tools', 'rules', 'timeLimit', 'mayAsk', 'outcomes'],
  ends: ['id', 'name', 'description'],
  outcomes: ['label', 'to', 'when', 'loop', 'limit'],
  connections: ['from', 'to', 'label', 'when', 'loop', 'limit'],
  tabs: ['id', 'name', 'question', 'icon', 'items'],
  things: ['id', 'name', 'description', 'facts', 'links'],
  facts: ['label', 'text'],
};
const ICONS = ['box', 'tool', 'book', 'bolt', 'bot', 'place', 'shield', 'money', 'warning', 'folder', 'list', 'truck'];
const BUILT_IN = ['flow', 'people', 'rules', 'rules and decisions', 'quy trình', 'con người', 'quy tắc', 'quy tắc và quyết định'];
const LISTS = ['inputs', 'outputs', 'tools', 'rules'];
const ITEMS = ['starts', 'steps', 'decisions', 'ends'];

/** Where the text stops being JSON, or undefined. */
function syntax(text) {
  const s = Array.from(text);
  let i = 0;
  const fail = (expected) => {
    const before = s.slice(0, i).join('').split('\n');
    throw { line: before.length, column: Array.from(before[before.length - 1]).length + 1, expected };
  };
  const space = () => {
    while (i < s.length && ' \t\r\n'.includes(s[i])) i++;
  };
  const string = () => {
    i++;
    while (i < s.length && s[i] !== '"') {
      if (s[i] < ' ') fail('no line break or control character inside a string');
      if (s[i] === '\\') {
        i++;
        if (s[i] === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(s.slice(i + 1, i + 5).join(''))) fail('four hex digits after \\u');
          i += 4;
        } else if (!'"\\/bfnrt'.includes(s[i] ?? 'x')) fail('a valid escape after \\');
      }
      i++;
    }
    if (s[i] !== '"') fail('a closing "');
    i++;
  };
  const value = (depth) => {
    space();
    if (depth > 40) fail('less nesting');
    const c = s[i];
    if (c === '{' || c === '[') {
      const end = c === '{' ? '}' : ']';
      i++;
      space();
      if (s[i] === end) return i++;
      for (;;) {
        if (c === '{') {
          space();
          if (s[i] !== '"') fail('a key in double quotes (no trailing comma)');
          string();
          space();
          if (s[i] !== ':') fail(':');
          i++;
        }
        value(depth + 1);
        space();
        if (s[i] === end) return i++;
        if (s[i] !== ',') fail(`, or ${end} (a " inside a string must be written \\")`);
        i++;
      }
    }
    if (c === '"') return string();
    const word = /^(-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(s.slice(i, i + 40).join(''));
    if (!word) fail('a value (no trailing comma, no comment)');
    i += word[0].length;
  };
  try {
    value(0);
    space();
    if (i < s.length) fail('the end of the file');
  } catch (e) {
    if (e.line === undefined) throw e;
    return e;
  }
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function check(data) {
  const problems = [];
  const add = (path, what) => problems.push(`${path}: ${what}`);
  if (!isObject(data)) return ['(top): the file must hold one object { ... }.'];
  const visible = [];
  const text = (obj, key, path, required) => {
    const v = obj[key];
    if (v === undefined) {
      if (required) add(path, `"${key}" is missing. Add it.`);
      return '';
    }
    if (typeof v !== 'string') {
      add(`${path}.${key}`, 'must be a text in quotes.');
      return '';
    }
    const clean = v.trim();
    if (required && !clean) add(`${path}.${key}`, 'is empty. Write it.');
    if (PLACEHOLDERS.includes(clean.toLowerCase())) add(`${path}.${key}`, `"${clean}" is a placeholder. When the person does not know something, leave the field out.`);
    if (clean) visible.push([`${path}.${key}`, clean]);
    return clean;
  };
  const keys = (obj, kind, path) => {
    for (const k of Object.keys(obj)) if (!KEYS[kind].includes(k)) add(path, `"${k}" is not a field here. Fields: ${KEYS[kind].join(', ')}.`);
  };
  const list = (obj, key, path) => {
    const v = obj[key];
    if (v === undefined) return [];
    if (!Array.isArray(v)) {
      add(`${path}${key}`, 'must be a list [ ... ].');
      return [];
    }
    return v.map((x, i) => [x, `${path}${key}[${i}]`]).filter(([x, p]) => isObject(x) || (add(p, 'must be an object { ... }.'), false));
  };

  keys(data, 'top', '(top)');
  if (data.version !== undefined && data.version !== 1) add('version', 'must be 1.');
  if (data.lang !== 'vi' && data.lang !== 'en') add('lang', 'must be "vi" or "en": the language of the process. For another language use "en".');
  text(data, 'title', '(top)', true);
  text(data, 'summary', '(top)', false);

  const roles = new Set();
  for (const [r, path] of list(data, 'roles', '')) {
    keys(r, 'roles', path);
    const id = typeof r.id === 'string' ? r.id : '';
    if (!ID.test(id)) add(`${path}.id`, 'must be letters without accents, digits, - or _, starting with a letter.');
    else if (roles.has(id)) add(`${path}.id`, `"${id}" is used twice. Give each role its own id.`);
    roles.add(id);
    text(r, 'name', path, true);
    text(r, 'about', path, false);
  }
  // One role, or, where several people do it or decide together, a list of them.
  const role = (obj, key, path, several) => {
    const v = obj[key];
    if (v === undefined || v === '') return;
    const one = (id, at) => {
      if (typeof id !== 'string') add(at, 'must be the id of a role, in quotes' + (several ? ', or a list of ids.' : '.'));
      else if (!roles.has(id)) add(at, `"${id}" is not the id of a role. Use one of: ${[...roles].join(', ') || '(none yet)'}, add the role to "roles", or leave "${key}" out.`);
    };
    if (!several || !Array.isArray(v)) return one(v, `${path}.${key}`);
    if (!v.length) add(`${path}.${key}`, `is an empty list. Name the role, or leave "${key}" out.`);
    v.forEach((id, i) => {
      one(id, `${path}.${key}[${i}]`);
      if (typeof id === 'string' && v.indexOf(id) < i) add(`${path}.${key}[${i}]`, `"${id}" is named twice.`);
    });
  };

  const items = new Map();
  const all = [];
  const stages = new Set();
  const links = [];
  const link = (l, path, from) => {
    if (l.loop !== undefined && typeof l.loop !== 'boolean') add(`${path}.loop`, 'must be true or false.');
    if (l.limit !== undefined && !(Number.isInteger(l.limit) && l.limit > 0)) add(`${path}.limit`, 'must be a whole number above 0.');
    if (l.limit !== undefined && l.loop !== true) add(`${path}.limit`, 'only a way that goes back has a limit. Add "loop": true or remove "limit".');
    text(l, 'when', path, false);
    links.push({ from, to: typeof l.to === 'string' ? l.to : '', path, loop: l.loop === true });
  };
  for (const kind of ITEMS) {
    for (const [x, path] of list(data, kind, '')) {
      keys(x, kind, path);
      const id = typeof x.id === 'string' ? x.id : '';
      const name = text(x, 'name', path, true);
      if (!ID.test(id)) add(`${path}.id`, 'must be letters without accents, digits, - or _, starting with a letter.');
      else if (items.has(id)) add(`${path}.id`, `"${id}" is used twice (also at ${items.get(id).path}). Give each box its own id.`);
      else {
        const item = { id, kind, path, label: `"${name || id}"` };
        items.set(id, item);
        all.push(item);
      }
      text(x, 'description', path, false);
      for (const key of ['timeLimit', 'mayAsk']) if (KEYS[kind].includes(key)) text(x, key, path, false);
      if (KEYS[kind].includes('stage')) {
        const stage = text(x, 'stage', path, false);
        if (stage) stages.add(stage);
      }
      for (const key of LISTS) {
        if (!KEYS[kind].includes(key) || x[key] === undefined) continue;
        if (!Array.isArray(x[key])) add(`${path}.${key}`, 'must be a list of texts ["...", "..."].');
        else x[key].forEach((v, i) => text({ [i]: v }, i, `${path}.${key}`, true));
      }
      if (kind === 'steps') {
        role(x, 'role', path, true);
        if (x.needsPerson !== undefined && typeof x.needsPerson !== 'boolean') add(`${path}.needsPerson`, 'must be true or false.');
      }
      if (kind === 'decisions') {
        role(x, 'decider', path, true);
        const outcomes = list(x, 'outcomes', `${path}.`);
        if (outcomes.length < 2) add(`${path}.outcomes`, `the decision "${name}" needs at least two outcomes, for example the yes way and the no way. Ask the person what happens otherwise.`);
        for (const [o, p] of outcomes) {
          keys(o, 'outcomes', p);
          text(o, 'label', p, true);
          link(o, p, id);
        }
      }
    }
  }
  for (const [c, path] of list(data, 'connections', '')) {
    keys(c, 'connections', path);
    text(c, 'label', path, false);
    const from = typeof c.from === 'string' ? c.from : '';
    const a = items.get(from);
    if (!a) add(`${path}.from`, `there is no box with the id "${from}".`);
    else if (a.kind === 'ends') add(`${path}.from`, `${a.label} is an end. Nothing leads out of an end.`);
    else if (a.kind === 'decisions') add(path, `${a.label} is a decision. Write its ways in its own "outcomes", not in "connections".`);
    link(c, path, from);
  }
  const good = [];
  for (const l of links) {
    const a = items.get(l.from);
    if (!a) continue;
    const b = items.get(l.to);
    if (!b) add(`${l.path}.to`, `${a.label} leads to "${l.to}", but there is no box with that id. Add the box or point to another.`);
    else if (b.kind === 'starts') add(`${l.path}.to`, `${a.label} leads into the start ${b.label}. Point to the first step instead.`);
    else if (a === b) add(`${l.path}.to`, `${a.label} leads to itself. Point to another box.`);
    else good.push(l);
  }
  for (const [s, path] of list(data, 'stages', '')) {
    keys(s, 'stages', path);
    const name = text(s, 'name', path, true);
    text(s, 'about', path, false);
    role(s, 'lead', path);
    if (name && !stages.has(name)) add(`${path}.name`, `no step or decision has "stage": "${name}". Use the same words, or remove this entry.`);
  }
  if (!all.some((i) => i.kind === 'starts')) add('starts', 'is missing. Say where the work begins.');
  if (!all.some((i) => i.kind === 'ends')) add('ends', 'is missing. Say where the work ends.');
  if (!all.some((i) => i.kind === 'steps' || i.kind === 'decisions')) add('steps', 'is missing. A process needs at least one step.');

  const out = (id) => good.filter((l) => l.from === id);
  for (const i of all) if ((i.kind === 'starts' || i.kind === 'steps') && !out(i.id).length) add(i.path, `${i.label} leads nowhere. Add a connection from "${i.id}" to the next step or to an end.`);

  // Reachable from a start. A part that is cut off is named where it begins, not box by box.
  const walk = (first, next) => {
    const seen = new Set(first);
    for (const id of seen) for (const n of next(id)) seen.add(n);
    return seen;
  };
  const starts = all.filter((i) => i.kind === 'starts').map((i) => i.id);
  const reached = walk(starts, (id) => out(id).map((l) => l.to));
  if (starts.length) {
    const lost = all.filter((i) => !reached.has(i.id));
    const heads = lost.filter((i) => !good.some((l) => l.to === i.id && !l.loop && !reached.has(l.from)));
    for (const i of heads.length ? heads : lost.slice(0, 1)) add(i.path, `${i.label} cannot be reached from a start. Connect an earlier step to it, or remove it.`);
  }
  // A circle that nothing marks.
  const state = new Map();
  const visit = (id) => {
    state.set(id, 1);
    for (const l of out(id)) {
      if (l.loop) continue;
      if (state.get(l.to) === 1) add(l.path, `this way goes back from ${items.get(l.from).label} to ${items.get(l.to).label}. Mark it with "loop": true.`);
      else if (!state.has(l.to)) visit(l.to);
    }
    state.set(id, 2);
  };
  for (const id of [...starts, ...all.map((i) => i.id)]) if (!state.has(id)) visit(id);
  // Only when nothing else is wrong: another fault is then not the cause.
  const ends = all.filter((i) => i.kind === 'ends').map((i) => i.id);
  const finishes = walk(ends, (id) => good.filter((l) => l.to === id).map((l) => l.from));
  const stuck = all.find((i) => reached.has(i.id) && !finishes.has(i.id));
  if (ends.length && stuck && !problems.length) add(stuck.path, `from ${stuck.label} no end can be reached. Add a way out of this circle.`);

  // Extra tabs: things of one kind, each linked to the flow, to a person or to a thing of another tab.
  const things = new Map();
  const tabs = list(data, 'tabs', '');
  if (tabs.length > 4) add('tabs', `there are ${tabs.length} tabs; at most 4. Keep the ones that matter most and write the rest as text in the steps.`);
  const tabIds = new Set();
  for (const [tab, path] of tabs) {
    keys(tab, 'tabs', path);
    const id = typeof tab.id === 'string' ? tab.id : '';
    if (!ID.test(id)) add(`${path}.id`, 'must be letters without accents, digits, - or _, starting with a letter.');
    else if (tabIds.has(id)) add(`${path}.id`, `"${id}" is used twice. Give each tab its own id.`);
    tabIds.add(id);
    const name = text(tab, 'name', path, true);
    const question = text(tab, 'question', path, true);
    if (Array.from(name).length > 30) add(`${path}.name`, 'is too long for a tab: 30 characters at most.');
    if (Array.from(question).length > 60) add(`${path}.question`, 'is too long: 60 characters at most.');
    if (BUILT_IN.includes(name.normalize('NFC').toLowerCase())) add(`${path}.name`, `the page already has the tab "${name}". Remove this one.`);
    if (tab.icon !== undefined && !ICONS.includes(tab.icon)) add(`${path}.icon`, `must be one of: ${ICONS.join(', ')}.`);
    if (tab.items === undefined || (Array.isArray(tab.items) && !tab.items.length)) add(`${path}.items`, 'this tab has no items. Add them, or remove the tab.');
    for (const [x, p] of list(tab, 'items', `${path}.`)) {
      keys(x, 'things', p);
      const xid = typeof x.id === 'string' ? x.id : '';
      const label = text(x, 'name', p, true);
      const thing = { id: xid, path: p, tab: path, label: `"${label || xid}"`, links: [], written: false };
      if (!ID.test(xid)) add(`${p}.id`, 'must be letters without accents, digits, - or _, starting with a letter.');
      else if (things.has(xid) || items.has(xid) || roles.has(xid)) add(`${p}.id`, `"${xid}" is already the id of a role, a box or another item. Give each its own id.`);
      else things.set(xid, thing);
      text(x, 'description', p, false);
      if (x.facts !== undefined && !Array.isArray(x.facts)) add(`${p}.facts`, 'must be a list like [{"label": "...", "text": "..."}].');
      else
        for (const [f, q] of list(x, 'facts', `${p}.`)) {
          keys(f, 'facts', q);
          text(f, 'label', q, true);
          text(f, 'text', q, true);
        }
      if (x.links === undefined) continue;
      thing.written = !Array.isArray(x.links) || x.links.length > 0;
      if (!Array.isArray(x.links)) add(`${p}.links`, 'must be a list of ids, for example ["step-id"].');
      else
        x.links.forEach((v, i) => {
          if (typeof v !== 'string') add(`${p}.links[${i}]`, 'must be a text in quotes: an id, or the words of a stage.');
          else thing.links.push([v.trim(), `${p}.links[${i}]`]);
        });
    }
  }
  const stageWords = new Set([...stages].map((s) => s.normalize('NFC')));
  const linked = new Set();
  for (const thing of things.values()) {
    for (const [to, p] of thing.links) {
      const other = things.get(to);
      const box = items.get(to);
      if (other) {
        if (other.tab === thing.tab) add(p, `${thing.label} and ${other.label} are on the same tab. Link to steps, decisions, stages, roles or items of other tabs.`);
        else linked.add(to);
      } else if (box && roles.has(to)) add(p, `"${to}" is both the id of a role and of a box. Rename one of them.`);
      else if (box) {
        if (box.kind === 'starts' || box.kind === 'ends') add(p, `${box.label} is a start or an end. Link to a step, decision, stage, role or an item of another tab.`);
      } else if (!roles.has(to) && !stageWords.has(to.normalize('NFC'))) add(p, `there is nothing called "${to}". Use the id of a step, decision, role or item of another tab, or the exact words of a stage.`);
    }
  }
  for (const thing of things.values())
    if (!thing.written && !linked.has(thing.id)) add(thing.path, `${thing.label} is linked to nothing. Add to its "links" the id of the step where it is used, or remove it.`);

  // The page must never show an internal code.
  const codes = [...items.keys(), ...roles, ...things.keys()].filter((id) => id.length >= 3 && /[0-9_-]/.test(id));
  for (const [path, value] of visible)
    for (const id of codes)
      if (new RegExp(`(^|[^A-Za-z0-9_-])${id}($|[^A-Za-z0-9_-])`).test(value)) add(path, `shows the internal code "${id}". Write the name of the step or person instead.`);
  return problems;
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const read = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
const stop = (code, message) => {
  console.log(message);
  process.exit(code);
};

function main(args) {
  const [command, input, flag, output] = args;
  if (!['check', 'build', 'extract'].includes(command) || !input || (flag !== undefined && (flag !== '-o' || !output))) stop(2, 'Usage: check <data.json> | build <data.json> [-o <page.html>] | extract <page.html> [-o <data.json>]');
  let source;
  try {
    source = read(input);
  } catch {
    stop(2, `Cannot read ${input}`);
  }
  if (command === 'extract') {
    const start = source.indexOf(SLOT);
    const end = source.indexOf(END, start + SLOT.length);
    const body = start < 0 ? 'null' : source.slice(start + SLOT.length, end).trim();
    if (body === 'null') stop(1, `${input} holds no process data.`);
    const to = output ?? input.replace(/\.html?$/i, '') + '.json';
    writeFileSync(to, body + '\n');
    stop(0, `Wrote ${resolve(to)}`);
  }
  const bad = syntax(source);
  if (bad) stop(1, `${input} is not valid JSON: line ${bad.line}, column ${bad.column}: expected ${bad.expected}.`);
  const data = JSON.parse(source);
  const problems = check(data);
  if (problems.length) stop(1, `${problems.length} problem(s). Fix them in ${input} and run again.\n${problems.map((p, i) => `${i + 1}. ${p}`).join('\n')}`);
  if (command === 'check') stop(0, 'OK: no problems.');
  const template = read(join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'page.html'));
  const empty = SLOT + 'null' + END;
  if (!template.includes(empty)) stop(2, 'assets/page.html has no empty place for data.');
  // With every "<" escaped, the data cannot end the element it sits in.
  const page = template
    .replace('<html lang="vi">', () => `<html lang="${data.lang}">`)
    .replace('<title></title>', () => `<title>${escapeHtml(data.title.trim())}</title>`)
    .replace(empty, () => SLOT + source.trim().replace(/</g, '\\u003c') + END);
  const to = output ?? input.replace(/\.(json|txt)$/i, '') + '.html';
  writeFileSync(to, page);
  stop(0, `Wrote ${resolve(to)}`);
}

main(process.argv.slice(2));
