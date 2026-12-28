// The script checks: no AI, only the data in the page and the reply. What a case expects is in its expect.json.
// Words are compared without caring about capitals, and only as whole words ("5 ngày" is not in "15 ngày").

const SLOT = /<script type="application\/json" id="data">([\s\S]*?)<\/script>/;

/** The data inside a finished page, or null. */
export function pageData(html) {
  try {
    const data = JSON.parse(SLOT.exec(html)[1]);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

const norm = (s) => String(s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const has = (text, word) => {
  const w = norm(word);
  const before = /^\d/.test(w) ? '(?<![\\p{L}\\p{N}]|\\d[.,])' : '(?<![\\p{L}\\p{N}])';
  return new RegExp(`${before}${escape(w)}(?![\\p{L}\\p{N}])`, 'u').test(norm(text));
};
const any = (text, words) => words.some((w) => has(text, w));

// Every text a reader can see under some value; ids and the text of embedded files are not among them.
const NOT_SEEN = ['id', 'to', 'from', 'role', 'decider', 'lead', 'links', 'icon', 'kind', 'lang', 'key', 'version'];
const words = (v, out = []) => {
  if (typeof v === 'string' || typeof v === 'number') out.push(String(v));
  else if (Array.isArray(v)) v.forEach((x) => words(x, out));
  else if (v) for (const [k, x] of Object.entries(v)) if (!NOT_SEEN.includes(k)) words(x, out);
  return out;
};
const list = (v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]);

/** Can every wanted thing have its own one among those that fit it? Returns the wanted ones that are left without. */
function unmatched(wanted, have, fits) {
  const owner = new Map();
  const place = (w, seen) =>
    have.some((h, i) => {
      if (seen.has(i) || !fits(w, h)) return false;
      seen.add(i);
      if (owner.has(i) && !place(owner.get(i), seen)) return false;
      owner.set(i, w);
      return true;
    });
  return wanted.filter((w) => !place(w, new Set()));
}

/**
 * expect: the case's expect.json. result: { data (or null), reply, problems (what the tool says about the data),
 * pages (the text of every HTML file the run made) }. Returns [{ check, ok, detail }].
 */
export function runChecks(expect, { data, reply = '', problems = [], pages = [] }) {
  const results = [];
  const add = (check, ok, detail = '') => results.push({ check, ok: !!ok, detail: ok ? '' : detail });

  if (expect.mustAsk) {
    // A question, or a choice put to the person.
    const asks = /[?？]/.test(reply) || any(reply, ['bạn chọn', 'chọn một', 'xác nhận giúp', 'cho mình biết', 'please choose', 'let me know']);
    add('asked first', asks && any(reply, expect.mustAsk), 'the reply asks nothing about the sensitive details');
  }
  if (expect.neverInPage) {
    const inside = pages.map((p) => `${p}\n${words(pageData(p)).join('\n')}\n${JSON.stringify(pageData(p))}`).join('\n');
    const found = expect.neverInPage.filter((w) => has(inside, w));
    add('nothing that must stay out', !found.length, `in a page: ${found.join(', ')}`);
  }
  if (!data) {
    if (expect.page !== 'optional') add('page built', false, 'no page with data was made');
    return results;
  }
  add('tool finds no problem', !problems.length, problems.slice(0, 3).join(' | '));

  const roles = list(data.roles);
  const roleName = (id) => roles.find((r) => r.id === id)?.name ?? '';
  const boxes = ['starts', 'steps', 'decisions', 'ends'].flatMap((k) => list(data[k]));
  const box = (id) => boxes.find((b) => b.id === id) ?? {};
  const textOf = (b) => [...words(b), ...list(b.role).map(roleName), ...list(b.decider).map(roleName)].join(' \n ');
  const all = [...words(data), ...boxes.map(textOf)].join(' \n ');
  const ends = list(data.ends);
  const links = [
    ...list(data.connections),
    ...list(data.decisions).flatMap((d) => list(d.outcomes).map((o) => ({ ...o, from: d.id }))),
  ];
  const loops = links.filter((l) => l.loop === true);

  if (expect.roles) {
    const missing = unmatched(expect.roles, roles, (w, r) => any(r.name, w));
    add('roles', !missing.length, `missing: ${missing.map((w) => w[0]).join(', ')}`);
  }
  if (expect.decisions) {
    const fits = (w, d) =>
      any([textOf(d), ...list(d.outcomes).map((o) => textOf(box(o.to)))].join(' '), w.words) &&
      list(d.outcomes).length >= w.ways &&
      (w.by ?? []).every((who) => list(d.decider).some((id) => any(roleName(id), who)));
    const missing = unmatched(expect.decisions, list(data.decisions), fits);
    add('decisions and their ways', !missing.length, `missing, or with too few ways or the wrong decider: ${missing.map((w) => w.what).join('; ')}`);
  }
  if (expect.ends) add('ends', ends.length >= expect.ends, `${ends.length} ends, at least ${expect.ends} expected`);
  if (expect.endsSay) {
    const missing = expect.endsSay.filter((w) => !ends.some((e) => any(textOf(e), w)));
    add('named ends', !missing.length, `no end says: ${missing.map((w) => w[0]).join(', ')}`);
  }
  if (expect.loops) {
    const about = (l) => [textOf(box(l.from)), textOf(box(l.to)), l.label, l.when].join(' ');
    const missing = unmatched(expect.loops, loops, (w, l) => any(about(l), w.words) && (w.limit === undefined || l.limit === w.limit));
    add('ways back and their limits', !missing.length, `missing or with another limit: ${missing.map((w) => w.what).join('; ')}`);
  }
  if (expect.retries) {
    const { limit, wrongLimit, orSays, what } = expect.retries;
    const wrong = loops.some((l) => l.limit === wrongLimit);
    add('retry count', !wrong && (loops.some((l) => l.limit === limit) || any(all, orSays)), `${what}; ${wrong ? `a way back says ${wrongLimit}` : 'not said'}`);
  }
  if (expect.switchedOff) {
    const { words: part, mustSay, what } = expect.switchedOff;
    const naming = [...boxes.map(textOf), ...links.map((l) => [l.label, l.when].join(' '))].filter((t) => any(t, part));
    add('switched-off part', naming.every((t) => any(t, mustSay)), `${what} is drawn without saying it is off unless turned on`);
  }
  for (const w of expect.says ?? []) add(`says "${w[0]}"`, any(all, w), 'not in the page');

  const tabs = list(data.tabs);
  add('no extra tab', tabs.length <= (expect.tabs ?? 0), `tabs: ${tabs.map((t) => t.name).join(', ')}`);
  if (expect.tabHolds) {
    // All of them in one tab, each by an item of its own.
    const left = tabs.map((t) => unmatched(expect.tabHolds, list(t.items), (w, i) => any(i.name, w))).sort((a, b) => a.length - b.length)[0] ?? expect.tabHolds;
    add('tab holds', !left.length, `no tab holds: ${left.map((w) => w[0]).join(', ')}`);
  }
  const grids = tabs.filter((t) => t.grid !== undefined);
  if (!expect.grid) add('no grid', !grids.length, `grid on: ${grids.map((t) => t.name).join(', ')}`);
  else if (expect.grid !== 'optional') {
    add('grid', grids.length > 0, 'no tab is a grid');
    const things = tabs.flatMap((t) => list(t.items));
    const named = (name) => things.find((t) => has(t.name, name));
    const linked = (a, b) => a && b && (list(a.links).includes(b.id) || list(b.links).includes(a.id));
    const wrong = [];
    const columns = [...new Set(Object.values(expect.grid).flat())];
    for (const [row, on] of Object.entries(expect.grid))
      for (const column of columns) if (!!linked(named(row), named(column)) !== on.includes(column) || !named(row) || !named(column)) wrong.push(`${row}/${column}`);
    add('grid dots', !wrong.length, `wrong or missing: ${wrong.join(', ')}`);
  }
  const withFiles = [...boxes, ...tabs.flatMap((t) => list(t.items))].filter((b) => list(b.files).length);
  add('no file in the page', !withFiles.length, `files on: ${withFiles.map((b) => b.name).join(', ')}`);
  return results;
}
