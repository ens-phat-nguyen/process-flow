#!/usr/bin/env node
// Checks the data of a process and writes the page. No packages. flow.py does exactly the same.
//   node flow.mjs check data.json
//   node flow.mjs build data.json [-o page.html] [--refresh] [--allow=code,code]
//   node flow.mjs extract page.html [-o data.json]
//   node flow.mjs --version
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SLOT = '<script type="application/json" id="data">';
const END = '</' + 'script>';
const ID = /^[A-Za-z][A-Za-z0-9_-]*$/;
const PLACEHOLDERS = ['chưa rõ', 'không rõ', 'chưa biết', 'không biết', 'unknown', 'not known', 'n/a', 'tbd', 'todo', '?', '...', '…'];
const KEYS = {
  top: ['version', 'lang', 'title', 'summary', 'roles', 'stages', 'starts', 'steps', 'decisions', 'ends', 'connections', 'tabs'],
  roles: ['id', 'name', 'about', 'kind'],
  stages: ['name', 'about', 'lead'],
  starts: ['id', 'name', 'description'],
  steps: ['id', 'name', 'role', 'stage', 'description', 'inputs', 'outputs', 'tools', 'rules', 'timeLimit', 'needsPerson', 'mayAsk', 'waitsForAll', 'files'],
  decisions: ['id', 'name', 'decider', 'stage', 'description', 'inputs', 'outputs', 'tools', 'rules', 'timeLimit', 'mayAsk', 'outcomes', 'waitsForAll', 'files'],
  ends: ['id', 'name', 'description', 'waitsForAll'],
  outcomes: ['label', 'to', 'when', 'loop', 'limit'],
  connections: ['from', 'to', 'label', 'when', 'loop', 'limit'],
  tabs: ['id', 'name', 'question', 'icon', 'grid', 'items'],
  things: ['id', 'name', 'description', 'facts', 'links', 'files'],
  facts: ['label', 'text'],
  files: ['file', 'name', 'from', 'copied', 'partial', 'key', 'allowed'],
};
const ICONS = ['box', 'tool', 'book', 'bolt', 'bot', 'place', 'shield', 'money', 'warning', 'folder', 'list', 'truck'];
const BUILT_IN = ['flow', 'people', 'roles', 'vai trò', 'rules', 'rules and decisions', 'quy trình', 'con người', 'quy tắc', 'quy tắc và quyết định'];
const ROLE_KINDS = ['person', 'service', 'agent'];
const LISTS = ['inputs', 'outputs', 'tools', 'rules'];
const ITEMS = ['starts', 'steps', 'decisions', 'ends'];
const GRID_OF = ['roles', 'steps', 'stages'];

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

export function check(data, notes = []) {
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
    if (r.kind !== undefined && !ROLE_KINDS.includes(r.kind)) add(`${path}.kind`, `must be one of: ${ROLE_KINDS.join(', ')}. Leave it out for a person or a team.`);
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

  // A file is a path, or, after "extract", an object that says where the copy is and when it was made.
  const files = (obj, path) => {
    if (obj.files === undefined) return;
    if (!Array.isArray(obj.files)) return add(`${path}.files`, 'must be a list of file paths, for example ["forms/leave.md"].');
    obj.files.forEach((f, i) => {
      const at = `${path}.files[${i}]`;
      if (typeof f === 'string') {
        if (!f.trim()) add(at, 'is empty. Write the path of the file.');
      } else if (!isObject(f) || typeof f.file !== 'string' || !f.file.trim()) add(at, 'must be the path of a file in quotes, or { "file": "...", "name": "..." }.');
      else keys(f, 'files', at);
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
    if (!Array.isArray(l.to)) return void links.push({ from, to: typeof l.to === 'string' ? l.to : '', path, loop: l.loop === true });
    // A list: these ways all start together.
    if (l.to.length < 2 || l.to.length > 4) add(`${path}.to`, 'a list means these ways all start at the same time: name two to four boxes, or write one id as text.');
    if (l.loop === true) add(`${path}.loop`, 'a way back leads to one box. Write "to" as one id.');
    const split = { from, path, heads: [] };
    l.to.forEach((to, i) => {
      if (typeof to !== 'string') add(`${path}.to[${i}]`, 'must be the id of a box, in quotes.');
      else if (l.to.indexOf(to) < i) add(`${path}.to[${i}]`, `"${to}" is named twice.`);
      else {
        split.heads.push(to);
        links.push({ from, to, path, loop: l.loop === true, split, decided: items.get(from)?.kind === 'decisions' });
        return;
      }
    });
    splits.push(split);
  };
  const splits = [];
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
      if (KEYS[kind].includes('files')) files(x, path);
      if (KEYS[kind].includes('waitsForAll') && x.waitsForAll !== undefined) {
        if (typeof x.waitsForAll !== 'boolean') add(`${path}.waitsForAll`, 'must be true or false.');
        else if (x.waitsForAll && items.get(id)?.path === path) items.get(id).waits = true;
      }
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
    if (c.label !== undefined && links.length) links.filter((l) => l.path === path).forEach((l) => (l.labelled = true));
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
  if (!problems.length) together(add, all, items, good, splits);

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
      files(x, p);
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

  // A tab shown as a grid: its things down the side, one kind of thing across, a dot where they are linked.
  const stageOf = new Map();
  for (const kind of ['steps', 'decisions']) for (const x of Array.isArray(data[kind]) ? data[kind] : []) if (isObject(x) && typeof x.stage === 'string' && x.stage.trim()) stageOf.set(x.id, x.stage.trim().normalize('NFC'));
  for (const [tab, path] of tabs) {
    const of = tab.grid;
    if (of === undefined) continue;
    const other = tabs.find(([o]) => o !== tab && typeof o.id === 'string' && o.id === of);
    if (!GRID_OF.includes(of) && !other) {
      add(`${path}.grid`, `must be what the columns are: ${GRID_OF.map((g) => `"${g}"`).join(', ')}, or the id of another tab.`);
      continue;
    }
    if (problems.length) continue;
    const rows = [...things.values()].filter((t) => t.tab === path);
    const ofColumn = (id) => (of === 'roles' ? [id].filter((x) => roles.has(x)) : of === 'steps' ? [id].filter((x) => items.has(x)) : of === 'stages' ? [stageOf.get(id) ?? (stageWords.has(id.normalize('NFC')) ? id.normalize('NFC') : undefined)].filter(Boolean) : [id].filter((x) => things.get(x)?.tab === other[1]));
    const used = new Set();
    let shared = 0;
    for (const row of rows) {
      const linked = new Set(row.links.flatMap(([to]) => ofColumn(to)));
      // A link written on the other tab counts the same.
      if (other) for (const t of things.values()) if (t.tab === other[1] && t.links.some(([to]) => to === row.id)) linked.add(t.id);
      linked.forEach((c) => used.add(c));
      if (linked.size > 1) shared++;
    }
    const name = typeof tab.name === 'string' ? tab.name.trim() : '';
    if (!used.size) add(`${path}.grid`, `no item of "${name}" is linked to any of the columns, so the grid would be empty. Add the links, or remove "grid" to show cards.`);
    else if (rows.length < 4 || used.size < 3 || shared < 2)
      notes.push(`Note: the grid of "${name}" is nearly empty: ${rows.length} rows, ${used.size} columns with a dot, ${shared} rows linked to more than one. A grid is worth it from 4 rows, 3 columns and 2 rows linked to more than one. Unless the person asked for a grid, remove "grid" so that the tab shows cards. If they asked, keep it and tell them it is nearly empty.`);
  }

  // The page must never show an internal code.
  const codes = [...items.keys(), ...roles, ...things.keys()].filter((id) => id.length >= 3 && /[0-9_-]/.test(id));
  for (const [path, value] of visible)
    for (const id of codes)
      if (new RegExp(`(^|[^A-Za-z0-9_-])${id}($|[^A-Za-z0-9_-])`).test(value)) add(path, `shows the internal code "${id}". Write the name of the step or person instead.`);
  return problems;
}

/** Ways that start together, and the boxes that wait for all of them. Only run on data that is otherwise sound. */
function together(add, all, items, links, splits) {
  const reach = (from, stop) => {
    const seen = new Set([from]);
    for (const id of seen) for (const l of links) if (l.from === id && !l.loop && l.to !== stop) seen.add(l.to);
    return seen;
  };
  const name = (id) => items.get(id).label;
  for (const s of splits)
    if (links.some((l) => l.from === s.from && l.split !== s) && items.get(s.from).kind !== 'decisions')
      add(`${s.path}.to`, `${name(s.from)} starts ways together, so it can have no other way out. Put them all in one "to" list, or add a decision for the other way.`);
  const waits = all.filter((i) => i.waits).map((i) => i.id);
  const used = new Set();
  for (const s of splits) {
    const whole = s.heads.map((h) => reach(h));
    const common = waits.filter((w) => whole.every((set) => set.has(w)));
    s.join = common.find((w) => !common.some((o) => o !== w && reach(o).has(w)));
    if (s.join) used.add(s.join);
    s.ways = s.heads.map((h) => (h === s.join ? new Set() : reach(h, s.join)));
    if (s.heads.includes(s.join)) add(`${s.path}.to`, `${name(s.join)} waits for all the ways that start together at ${name(s.from)}, but one way leads straight to it with no step of its own. Add the step of that way, or take it out of the list.`);
  }
  for (const w of waits) {
    if (used.has(w)) continue;
    const part = splits.find((s) => s.ways.some((way) => way.has(w)));
    if (!part) add(items.get(w).path, `${name(w)} has "waitsForAll", but no ways that start together lead to it. Write "to" as a list where they start, or remove "waitsForAll".`);
    else add(items.get(w).path, `${name(w)} waits for all, but the way that starts at ${name(part.heads[part.ways.findIndex((way) => !way.has(w))])} can never reach it. Connect that way to it, or remove "waitsForAll".`);
  }
  for (const s of splits) {
    const within = new Set(s.ways.flatMap((way) => [...way]));
    for (const box of all) {
      const on = s.ways.flatMap((way, i) => (way.has(box.id) ? [i] : []));
      if (!on.length) continue;
      const into = links.filter((l) => l.to === box.id && !l.loop);
      // An end that either way may run into, by a decision or a named way, stops everything: it is no wait.
      const stops = box.kind === 'ends' && into.filter((l) => within.has(l.from)).every((l) => items.get(l.from).kind === 'decisions' || l.labelled);
      if (on.length > 1 && !stops)
        add(box.path, `${name(box.id)} is reached from two ways that start together at ${name(s.from)}. If the work waits there for all of them, add "waitsForAll": true. Otherwise give each way its own box.`);
      else if (box.kind !== 'ends' && into.some((l) => !within.has(l.from) && l.split !== s))
        add(box.path, `${name(box.id)} is on one of the ways that start together at ${name(s.from)}, and something outside those ways also leads to it. Give that other way its own box, or lead it to where the ways start.`);
    }
    for (const l of links) {
      if (!l.loop) continue;
      const a = s.ways.findIndex((way) => way.has(l.from));
      const b = s.ways.findIndex((way) => way.has(l.to));
      if (a >= 0 && b >= 0 && a !== b && !s.ways[a].has(l.to)) add(l.path, `this way goes back from ${name(l.from)} into another of the ways that run at the same time. Lead it back to ${name(s.from)} or a box before it.`);
    }
  }
}

// ---------- files put into the page ----------
// The tool copies the text itself. Nothing in a file is run or rewritten, and a file with what looks like
// sensitive data stops the build until the person has agreed to exactly that.
const FILE_MAX = 200 * 1024;
const TOTAL_MAX = 600 * 1024;

const PLAIN_WORDS = ['string', 'none', 'null', 'true', 'false', 'required', 'optional', 'hidden', 'here', 'your', 'the', 'xxxx', 'xxxxxx', 'xxxxxxxx', 'changeme', 'redacted'];
const digits = (s) => s.replace(/[^0-9]/g, '');
const luhn = (s) => [...digits(s)].reverse().reduce((sum, c, i) => sum + (i % 2 ? (c * 2 > 9 ? c * 2 - 9 : c * 2) : +c), 0) % 10 === 0;
// Kinds from the most to the least certain: what one kind has taken, a later one leaves. Group 1 is the value.
const SENSITIVE = [
  ['a private key', /(-----BEGIN [A-Z ]*PRIVATE KEY-----)/g],
  ['a key or token', /(?<![A-Za-z0-9])(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|xox[abprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|[sr]k_live_[A-Za-z0-9]{16,})/g],
  ['a key or token', /[Bb]earer[ \t]+([A-Za-z0-9._-]{20,})/g],
  ['an address with a password in it', /(?<![A-Za-z0-9+.-])([A-Za-z][A-Za-z0-9+.-]*:\/\/[^ \t/:@]+:[^ \t/@]+@[^ \t"')]+)/g],
  [
    'a password or secret',
    /(?:password|passwd|pwd|passcode|pin code|secret|api[_ -]?key|access[_ -]?key|client[_ -]?secret|token|mật khẩu|mat khau|mã pin)[A-Za-z0-9_]*["'`*]*[ \t]*(?:(?:[ \t]+[^ \t:=]{1,12}){0,2}?[ \t]*[:=]|[ \t]+(?:is|là)[ \t])[ \t]*["'`*]*([^ \t"'`<>{}$*|]{4,})/gi,
    (v, rest) => !PLAIN_WORDS.includes(v.toLowerCase().replace(/[.,;:)]+$/, '')) && (/[0-9!@#%^&+=?_]/.test(v) || /^["'`*.,;)]*[ \t]*$/.test(rest)),
  ],
  ['a private system address', /(?<![0-9.])((?:10\.[0-9]{1,3}|192\.168|172\.(?:1[6-9]|2[0-9]|3[01]))\.[0-9]{1,3}\.[0-9]{1,3})(?![0-9])/g],
  ['a private system address', /(https?:\/\/[A-Za-z0-9.-]+\.(?:internal|local|lan|corp|intranet)(?![A-Za-z0-9-])[^ \t"')]*)/g],
  ['a private system address', /(?<![A-Za-z0-9.@-])([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:internal|corp|intranet))(?![A-Za-z0-9.-])/g],
  ['an email address', /(?<![A-Za-z0-9._%+-])([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g, (v) => !/(@|\.)example(\.(com|org|net))?$/i.test(v)],
  ['a bank or card number', /(?<![0-9A-Za-z])([0-9](?:[ -]?[0-9]){12,18})(?![0-9A-Za-z])/g, (v) => luhn(v)],
  ['a bank or card number', /(?<![0-9A-Za-z])([A-Z]{2}[0-9]{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?)(?![0-9A-Za-z])/g],
  ['a bank or card number', /(?:account(?: number| no\.?)?|a\/c|stk|số tài khoản|so tai khoan)[^0-9\n]{0,12}([0-9][0-9 .-]{4,}[0-9])/gi],
  ['an identity number', /(?<![0-9-])([0-9]{3}-[0-9]{2}-[0-9]{4})(?![0-9-])/g],
  ['an identity number', /(?:cccd|cmnd|căn cước|chứng minh|passport|hộ chiếu|identity(?: card)?(?: number)?|national id|social security|tax id|mã số thuế)[^0-9\n]{0,15}([0-9][0-9 .-]{6,}[0-9])/gi],
  ['a phone number', /(?<![0-9A-Za-z.+-])(\+[0-9]{1,3}[ .-]?(?:\([0-9]{1,4}\)[ .-]?)?[0-9]{2,4}(?:[ .-]?[0-9]{2,4}){1,3}|0[0-9]{2,3}(?:[ .-]?[0-9]{3,4}){2})(?![0-9A-Za-z-])/g, (v) => digits(v).length >= 9 && digits(v).length <= 15],
];

const sha = (s) => createHash('sha1').update(s, 'utf8').digest('hex');

/** What in one file looks sensitive: each value once, with its lines. The code names that value in that file. */
function sensitive(text, key) {
  const found = new Map();
  text.normalize('NFC').split('\n').forEach((line, n) => {
    const taken = [];
    for (const [kind, pattern, ok] of SENSITIVE)
      for (const m of line.matchAll(pattern)) {
        const at = m.index + m[0].lastIndexOf(m[1]);
        const end = at + m[1].length;
        if (taken.some(([a, b]) => at < b && a < end) || (ok && !ok(m[1], line.slice(end)))) continue;
        taken.push([at, end]);
        const code = sha(`${key}\0${kind}\0${m[1]}`).slice(0, 8);
        const f = found.get(code) ?? found.set(code, { code, kind, lines: [] }).get(code);
        if (!f.lines.includes(n + 1)) f.lines.push(n + 1);
      }
  });
  return [...found.values()].sort((a, b) => a.lines[0] - b.lines[0]);
}

/** Every list of files in the data, with where it is written. */
function fileLists(data) {
  const out = [];
  const each = (list, path) => (Array.isArray(list) ? list : []).forEach((x, i) => isObject(x) && Array.isArray(x.files) && out.push([x, `${path}[${i}]`]));
  each(data.steps, 'steps');
  each(data.decisions, 'decisions');
  (Array.isArray(data.tabs) ? data.tabs : []).forEach((tab, n) => isObject(tab) && each(tab.items, `tabs[${n}].items`));
  return out;
}

const relative = (f) => !/^([\\/~]|[A-Za-z]:)/.test(f) && !f.split(/[\\/]/).includes('..');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The copies already in the page that is about to be written again. */
function earlier(page) {
  const old = new Map();
  if (!page || !existsSync(page)) return old;
  const source = read(page);
  const start = source.indexOf(SLOT);
  if (start < 0) return old;
  try {
    const data = JSON.parse(source.slice(start + SLOT.length, source.indexOf(END, start + SLOT.length)));
    for (const [x] of fileLists(data)) for (const f of x.files) if (isObject(f) && typeof f.text === 'string') old.set(f.key, f);
  } catch {
    return old;
  }
  return old;
}

/** Puts the text of every named file into the data. */
function gather(data, folder, { page, refresh, allow }) {
  const problems = [];
  const asks = [];
  const names = [];
  const old = earlier(page);
  const seen = new Set();
  let total = 0;
  for (const [x, path] of fileLists(data))
    x.files = x.files.map((spec, i) => {
      const at = `${path}.files[${i}]`;
      const given = typeof spec === 'string' ? { file: spec } : spec;
      const file = given.file.trim();
      const key = typeof given.key === 'string' && given.key ? given.key : sha(file).slice(0, 10);
      const kept = typeof spec === 'string' && !refresh ? old.get(key) : undefined;
      let entry = kept && { ...kept };
      if (!entry) {
        const full = resolve(folder, file);
        let bytes;
        try {
          const size = statSync(full).size;
          if (size > FILE_MAX) return void problems.push(`${at}: "${file}" is ${Math.ceil(size / 1024)} KB; one file may be ${FILE_MAX / 1024} KB at most. Leave it out, or make a shorter copy and use that. Tell the person.`);
          bytes = readFileSync(full);
        } catch {
          return void problems.push(`${at}: there is no file "${file}" (looked from the folder of the data file). Ask the person where it is, or leave it out and say so.`);
        }
        let text;
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch {
          text = '\0';
        }
        if (text.includes('\0') || text.startsWith('%PDF')) return void problems.push(`${at}: "${file}" is not a text file (a PDF, a Word file, a picture and the like cannot go in). Make a text or Markdown copy with the same words, or leave it out and say so.`);
        const name = typeof given.name === 'string' && given.name.trim() ? given.name.trim() : basename(file.replace(/\\/g, '/'));
        // Where it came from is shown only when it says nothing about the computer.
        const from = typeof given.from === 'string' ? given.from : given.name === undefined && relative(file) ? file : undefined;
        entry = {
          name,
          ...(from && from !== name ? { from } : {}),
          key,
          copied: typeof given.copied === 'string' ? given.copied : today(),
          ...(given.partial === true ? { partial: true } : {}),
          text: text.replace(/\r\n?/g, '\n'),
        };
      }
      const label = entry.from ?? entry.name;
      total += Buffer.byteLength(entry.text);
      names.push(label);
      const agreed = new Set([...allow, ...(Array.isArray(given.allowed) ? given.allowed : []), ...(old.get(key)?.allowed ?? []), ...(entry.allowed ?? [])]);
      const found = sensitive(entry.text, key);
      const open = found.filter((f) => !agreed.has(f.code));
      if (!seen.has(key)) for (const f of open) asks.push(`${label}, line ${f.lines.join(', ')}: ${f.kind} [code ${f.code}]`);
      seen.add(key);
      const yes = found.filter((f) => agreed.has(f.code)).map((f) => f.code);
      delete entry.allowed;
      const { text, ...rest } = entry;
      return { ...rest, ...(yes.length ? { allowed: yes } : {}), text };
    });
  if (total > TOTAL_MAX) problems.push(`files: together they are ${Math.ceil(total / 1024)} KB; a page may hold ${TOTAL_MAX / 1024} KB. Keep the ones the person needs most and say which you left out.`);
  return { problems, asks, names: [...new Set(names)] };
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const read = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
const stop = (code, message) => {
  console.log(message);
  process.exit(code);
};

// The number lives in SKILL.md, and only there.
const version = () => /^  version: "([^"]+)"/m.exec(read(join(dirname(fileURLToPath(import.meta.url)), '..', 'SKILL.md')))[1];

/** The data of a page back as files: the text of each copy beside the data, so that nothing has to be typed again. */
function unpack(data, to) {
  const folder = `${to.replace(/\.json$/i, '')}-files`;
  let n = 0;
  for (const [x] of fileLists(data))
    x.files = x.files.map((f) => {
      if (!isObject(f) || typeof f.text !== 'string') return f;
      mkdirSync(folder, { recursive: true });
      const name = `${++n}-${basename(String(f.name))}`;
      writeFileSync(join(folder, name), f.text);
      const { text, name: shown, ...rest } = f;
      return { file: `${basename(folder)}/${name}`, name: shown, ...rest };
    });
  return n;
}

const numbered = (list) => list.map((p, i) => `${i + 1}. ${p}`).join('\n');

function main(argv) {
  if (argv[0] === '--version') stop(0, version());
  const refresh = argv.includes('--refresh');
  const allow = argv.filter((a) => a.startsWith('--allow=')).flatMap((a) => a.slice(8).split(',')).filter(Boolean);
  const args = argv.filter((a) => a !== '--refresh' && !a.startsWith('--allow='));
  const [command, input, flag, output] = args;
  if (!['check', 'build', 'extract'].includes(command) || !input || (flag !== undefined && (flag !== '-o' || !output))) stop(2, 'Usage: check <data.json> | build <data.json> [-o <page.html>] [--refresh] [--allow=code,code] | extract <page.html> [-o <data.json>]');
  let source;
  try {
    source = read(input);
  } catch {
    stop(2, `Cannot read ${input}`);
  }
  if (command === 'extract') {
    const start = source.indexOf(SLOT);
    const end = source.indexOf(END, start + SLOT.length);
    let body = start < 0 ? 'null' : source.slice(start + SLOT.length, end).trim();
    if (body === 'null') stop(1, `${input} holds no process data.`);
    const to = output ?? input.replace(/\.html?$/i, '') + '.json';
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      data = null;
    }
    if (isObject(data) && unpack(data, to)) body = JSON.stringify(data, null, 1);
    writeFileSync(to, body + '\n');
    stop(0, `Wrote ${resolve(to)}`);
  }
  const bad = syntax(source);
  if (bad) stop(1, `${input} is not valid JSON: line ${bad.line}, column ${bad.column}: expected ${bad.expected}.`);
  const data = JSON.parse(source);
  const notes = [];
  const problems = check(data, notes);
  const to = output ?? input.replace(/\.(json|txt)$/i, '') + '.html';
  const withFiles = !problems.length && fileLists(data).some(([x]) => x.files.length);
  let names = [];
  if (withFiles) {
    const got = gather(data, dirname(resolve(input)), { page: to, refresh, allow });
    problems.push(...got.problems);
    names = got.names;
    if (!problems.length && got.asks.length)
      stop(3, `Not built: what goes into the page may be sensitive, and anyone who gets the page can read it.\n${numbered(got.asks)}\nAsk the person in plain words what each one is and whether to keep it, leave that part out, or leave the file out. Do not repeat the value. After a yes, build again with --allow= and the codes they agreed to, and no others.`);
  }
  if (problems.length) stop(1, `${problems.length} problem(s). Fix them in ${input} and run again.\n${numbered(problems)}`);
  const said = [...notes, ...(names.length ? [`Files in the page: ${names.join(', ')}. Tell the person.`] : [])];
  if (command === 'check') stop(0, ['OK: no problems.', ...said].join('\n'));
  const template = read(join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'page.html'));
  const empty = SLOT + 'null' + END;
  if (!template.includes(empty)) stop(2, 'assets/page.html has no empty place for data.');
  // With every "<" escaped, the data cannot end the element it sits in.
  const body = withFiles ? JSON.stringify(data, null, 1) : source.trim();
  const page = template
    .replace('<html lang="vi">', () => `<html lang="${data.lang}">`)
    .replace('<title></title>', () => `<title>${escapeHtml(data.title.trim())}</title>`)
    .replace(empty, () => SLOT + body.replace(/</g, '\\u003c') + END);
  writeFileSync(to, page);
  stop(0, [`Wrote ${resolve(to)}`, ...said].join('\n'));
}

main(process.argv.slice(2));
