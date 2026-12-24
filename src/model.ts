// Turns a process into what the viewer shows: boxes and lines of the flow, and parts with their connections.
import type { Doc, Item, Link, RoleKind, TextFile } from './data.ts';
import { blocks, type Block } from './parallel.ts';
import { t } from './text.ts';

export type Person = 'waits' | 'approve' | 'ask';
export type PartKind = 'start' | 'step' | 'decision' | 'end' | 'stage' | 'role' | 'entry';
export type Group = { label: string; ids: string[]; plain: string[] };
/** `links` are parts, shown as chips that open them. */
export type Setting = { label: string; text?: string[]; chips?: string[]; links?: string[] };
/** `on`: the columns a row has a dot in. A group with no label is all of them, when headings would say nothing. */
export type Grid = { columns: string[]; groups: { label: string; rows: { id: string; on: string[] }[] }[] };
export type TabView = { id: string; name: string; question: string; icon: string; entries: string[]; grid?: Grid };
export type Part = { id: string; kind: PartKind; name: string; kindText: string; purpose: string; status?: string; in: Group[]; out: Group[]; settings: Setting[];
  /** For a thing on an extra tab: its tab, and the steps, decisions and stages it is linked to. */
  tab?: string; icon?: string; uses?: string[];
  /** For a role: what it is. */
  role?: RoleKind;
  files?: TextFile[] };
export type Node = { id: string; ref: string; kind: 'stage' | 'step'; stage?: string; end?: boolean; frame?: boolean; title: string; icon: 'queue' | 'work' | 'check' | 'end'; subtitle: string; fact: string; role: number; person?: Person; asks: boolean;
  /** A bar that says several ways start together, or that all of them are waited for. */
  bar?: 'split' | 'join' | 'and';
  room?: string;
  /** Its detail holds the text of a file. */
  file?: boolean };
export type Edge = { id: string; ref: string; source: string; target: string; label: string; when: string; way: 'main' | 'back' | 'skip';
  /** One of several ways that start together. */
  split?: string };
export type Model = { blocks: Block[]; kinds: RoleKind[]; tabs: TabView[]; nodes: Node[]; edges: Edge[]; parts: Record<string, Part>; people: { id: string; does: string[]; decides: string[] }[]; rules: { deciders: { who: string; ids: string[] }[]; checks: string[]; limits: string[]; loops: { id: string; text: string }[] } };

/**
 * The normal path. From the start, at each fork: the first way written, unless it is much shorter than the
 * longest way from there: less than half its steps and decisions, and more than one fewer. So a short way out
 * ("no, stop here") does not take the line from the rest of the process, a small detour does not either, and
 * the order of the ends says nothing.
 */
export function mainPath(doc: Doc): { links: Set<Link>; order: string[] } {
  const starts = doc.items.filter((i) => i.kind === 'start').map((i) => i.id);
  const ends = new Set(doc.items.filter((i) => i.kind === 'end').map((i) => i.id));
  const out = (id: string) => doc.links.filter((l) => l.from === id && !l.loop);
  // How many boxes lie ahead on the longest way to an end. No end ahead: less than nothing.
  const known = new Map<string, number>();
  const far = (id: string): number => {
    if (ends.has(id)) return 0;
    const seen = known.get(id);
    if (seen !== undefined) return seen;
    known.set(id, -Infinity);
    const length = 1 + Math.max(-Infinity, ...out(id).map((l) => far(l.to)));
    known.set(id, length);
    return length;
  };
  const usual = <T,>(list: T[], length: (x: T) => number) => {
    const most = Math.max(...list.map(length));
    return most < 0 ? undefined : list.find((x) => length(x) >= Math.min(most / 2, most - 1));
  };
  const links = new Set<Link>();
  const together = blocks(doc.items, doc.links);
  const follow = (at: string | undefined, stop?: string) => {
    while (at !== undefined && at !== stop && !ends.has(at)) {
      // Ways that start together count as one way out, as long as the longest of them.
      const ways = new Map<string | Link, Link[]>();
      for (const l of out(at)) (ways.get(l.split ?? l) ?? ways.set(l.split ?? l, []).get(l.split ?? l)!).push(l);
      const next = usual([...ways.values()], (w) => Math.max(...w.map((l) => far(l.to))));
      if (!next || links.has(next[0])) return;
      for (const l of next) links.add(l);
      const block = next[0].split ? together.find((b) => b.key === next[0].split) : undefined;
      if (!block) {
        at = next[0].to;
        continue;
      }
      // All of them happen, so each of them is part of the normal path.
      for (const l of next) follow(l.to, block.join ?? stop);
      at = block.join;
    }
  };
  follow(usual(starts, far));
  // Every box in reading order: from the starts, the normal path first, then the other ways as written.
  const order: string[] = [];
  const done = new Set<string>();
  const joins = new Set(together.map((b) => b.join));
  const walk = (id: string) => {
    if (done.has(id)) return;
    // What waits for all comes after all of them.
    if (joins.has(id) && doc.links.some((l) => l.to === id && !l.loop && !done.has(l.from))) return;
    done.add(id);
    order.push(id);
    for (const l of out(id).sort((a, b) => Number(links.has(b)) - Number(links.has(a)))) walk(l.to);
  };
  for (const id of [...starts, ...doc.items.map((i) => i.id)]) walk(id);
  for (const i of doc.items) if (!done.has(i.id)) order.push(i.id);
  return { links, order };
}

const unique = <T,>(list: T[]) => [...new Set(list)];

export function model(doc: Doc): Model {
  const roleName = (id?: string) => doc.roles.find((r) => r.id === id)?.name ?? '';
  const roleAt = (id?: string) => doc.roles.findIndex((r) => r.id === id);
  // Always in the order of the roles, so that the same two people read the same everywhere.
  const names = (by: string[]) => t.and(doc.roles.filter((r) => by.includes(r.id)).map((r) => r.name));
  const byId = new Map(doc.items.map((i) => [i.id, i]));
  const { links: main, order } = mainPath(doc);
  const together = blocks(doc.items, doc.links);
  const kindOf = (id: string) => doc.roles.find((r) => r.id === id)!.kind;
  const kinds = (['person', 'service', 'agent'] as const).filter((k) => doc.roles.some((r) => r.kind === k));
  // Only a person or a team is waited for, or decides with the mark. No role named: as the data says.
  const human = (i: Item) => (i.kind === 'decision' ? i.by.some((r) => kindOf(r) === 'person') : i.needsPerson && (!i.by.length || i.by.some((r) => kindOf(r) === 'person')));

  // Parts are numbered: a number in the address says nothing about the data.
  const parts: Record<string, Part> = {};
  const partOf = new Map<string, string>();
  const add = (key: string, p: Omit<Part, 'id' | 'in' | 'out' | 'settings' | 'purpose'> & Partial<Part>) => {
    const id = `p${partOf.size + 1}`;
    partOf.set(key, id);
    parts[id] = { in: [], out: [], settings: [], purpose: '', ...p, id };
    return id;
  };
  const group = (side: Group[], label: string) => side.find((g) => g.label === label) ?? (side.push({ label, ids: [], plain: [] }), side[side.length - 1]);
  const put = (side: Group[], label: string, id: string) => {
    const g = group(side, label);
    if (!g.ids.includes(id)) g.ids.push(id);
  };

  const stageOf = (i: Item) => i.stage ?? '';
  const stageNames = unique(order.map((id) => stageOf(byId.get(id)!)).filter(Boolean));
  const inStage = (name: string) => order.map((id) => byId.get(id)!).filter((i) => stageOf(i) === name);

  const settings = (label: string, values: string[]): Setting[] => (values.length ? [{ label, text: values }] : []);
  for (const i of doc.items) {
    const stage = stageOf(i);
    const mates = stage ? inStage(stage).filter((x) => x.kind === 'step') : [];
    add(i.id, {
      kind: i.kind,
      name: i.name,
      kindText: i.kind === 'step' && stage ? t.stepOf(mates.indexOf(i) + 1, mates.length, stage) : i.kind === 'decision' && i.stage ? t.decisionIn(i.stage) : t.kind[i.kind],
      purpose: i.description,
      files: i.files,
      status: !human(i) ? undefined : i.kind === 'decision' ? t.badgeDecide : t.badgeAct,
      settings: [
        ...settings(t.needs, i.inputs),
        ...settings(t.gives, i.outputs),
        ...(i.tools.length ? [{ label: t.tools, chips: i.tools }] : []),
        ...settings(t.rules, i.rules),
        ...settings(t.timeLimit, i.timeLimit ? [i.timeLimit] : []),
        ...settings(t.waits, human(i) && i.kind !== 'decision' ? [t.waitsText] : []),
        ...settings(t.waitsForAll, together.some((b) => b.join === i.id) ? [t.waitsForAllText] : []),
        ...settings(t.ask, i.mayAsk ? [i.mayAsk] : []),
        ...settings(
          t.then,
          doc.links.filter((l) => l.from === i.id).flatMap((l, _, all) => {
            const same = l.split ? all.filter((o) => o.split === l.split) : [l];
            if (same[0] !== l) return [];
            const note = [l.loop && l.limit ? t.atMost(l.limit) : '', l.when].filter(Boolean).join('. ');
            const where = t.and(same.map((o) => byId.get(o.to)!.name));
            return [`${l.label ? `${l.label}: ` : ''}${l.split ? `${t.atOnce}: ` : ''}${where}${note ? ` (${note})` : ''}`];
          }),
        ),
      ],
    });
  }
  for (const name of stageNames) add(`stage ${name}`, { kind: 'stage', name, kindText: t.kind.stage, purpose: doc.stages.find((s) => s.name === name)?.about ?? '' });
  for (const r of doc.roles) add(`role ${r.id}`, { kind: 'role', name: r.name, kindText: r.kind === 'person' ? t.kind.role : t.roleKind[r.kind], purpose: r.about, role: r.kind });

  // ---------- connections ----------
  for (const i of doc.items) {
    const me = parts[partOf.get(i.id)!];
    const stage = stageOf(i);
    if (stage) {
      put(me.in, t.partOf, partOf.get(`stage ${stage}`)!);
      put(parts[partOf.get(`stage ${stage}`)!].out, t.stageSteps, me.id);
    }
    for (const who of i.by) {
      const role = parts[partOf.get(`role ${who}`)!];
      put(me.in, i.kind === 'decision' ? t.decidedBy : t.doneByGroup, role.id);
      put(role.out, i.kind === 'decision' ? t.decidesList : t.does, me.id);
    }
  }
  for (const l of doc.links) {
    const from = parts[partOf.get(l.from)!];
    const to = parts[partOf.get(l.to)!];
    // The outcomes of a decision are the headings of its right side.
    const outcome = from.kind === 'decision' && l.label ? l.label : '';
    put(from.out, l.split ? (outcome ? `${outcome} (${t.atOnce})` : t.atOnce) : outcome || t.next, to.id);
    put(to.in, together.some((b) => b.join === l.to) ? t.waitsFor : t.previous, from.id);
  }
  // A stage leads where its steps lead outside it.
  for (const name of stageNames) {
    const stage = parts[partOf.get(`stage ${name}`)!];
    for (const l of doc.links) {
      const [a, b] = [byId.get(l.from)!, byId.get(l.to)!];
      if (stageOf(a) === name && stageOf(b) !== name) put(stage.out, l.label || t.next, partOf.get(b.id)!);
      if (stageOf(b) === name && stageOf(a) !== name) put(stage.in, t.previous, partOf.get(a.id)!);
    }
  }

  // ---------- extra tabs ----------
  // Each link is written once, on a thing of a tab, and shown from both ends.
  function extraTabs(): TabView[] {
    const at = new Map(order.map((id, i) => [id, i]));
    const entries = doc.tabs.flatMap((tab, n) => tab.entries.map((e) => ({ e, tab, view: `t${n + 1}`, key: `entry ${e.id}` })));
    for (const { e, tab, view } of entries) {
      add(`entry ${e.id}`, { kind: 'entry', name: e.name, kindText: tab.name, purpose: e.description, tab: view, icon: tab.icon, uses: [], files: e.files });
      parts[partOf.get(`entry ${e.id}`)!].settings = e.facts.map((f) => ({ label: f.label, text: [f.text] }));
    }
    const target = (link: string) => partOf.get(`entry ${link}`) ?? (byId.get(link)?.kind === 'step' || byId.get(link)?.kind === 'decision' ? partOf.get(link) : undefined) ?? (doc.roles.some((r) => r.id === link) ? partOf.get(`role ${link}`) : undefined) ?? partOf.get(`stage ${link.normalize('NFC')}`);
    const pairs = new Map<string, [string, string]>();
    for (const { e, key } of entries)
      for (const link of e.links) {
        const [a, b] = [partOf.get(key)!, target(link)];
        if (b && a !== b) pairs.set([a, b].sort().join(' '), [a, b]);
      }
    const heading = (p: Part) => (p.kind === 'entry' ? p.kindText : t.groups[p.kind as 'step']);
    for (const [a, b] of pairs.values()) {
      for (const [from, to] of [[parts[a], parts[b]], [parts[b], parts[a]]]) {
        if (from.kind !== 'entry') continue;
        if (to.kind === 'entry' || to.kind === 'role') put(from.out, heading(to), to.id);
        else (put(from.in, heading(to), to.id), from.uses!.push(to.id));
      }
    }
    // What a step, decision, stage or role is linked to, under the name of each tab.
    for (const part of Object.values(parts)) {
      if (part.kind === 'entry') continue;
      for (const tab of doc.tabs) {
        const linked = tab.entries.map((e) => partOf.get(`entry ${e.id}`)!).filter((id) => [...pairs.values()].some(([a, b]) => a === id && b === part.id));
        if (linked.length) part.settings.push({ label: tab.name, links: linked });
      }
    }
    // Things stand in the order the process meets them; those no step uses come last, as written.
    const met = (id: string) => Math.min(Infinity, ...parts[id].uses!.map((u) => {
      const box = [...partOf].find(([, part]) => part === u)![0];
      return box.startsWith('stage ') ? Math.min(...inStage(box.slice(6)).map((i) => at.get(i.id)!)) : at.get(box)!;
    }));
    const views: TabView[] = doc.tabs.map((tab, n) => ({
      id: `t${n + 1}`,
      name: tab.name,
      question: tab.question,
      icon: tab.icon,
      entries: tab.entries.map((e) => partOf.get(`entry ${e.id}`)!).map((id, i) => ({ id, i, m: met(id) })).sort((a, b) => (a.m === b.m ? a.i - b.i : a.m < b.m ? -1 : 1)).map((x) => x.id),
    }));
    doc.tabs.forEach((tab, n) => tab.grid && (views[n].grid = grid(views, n, tab.grid, [...pairs.values()])));
    return views;
  }

  /** The grid of a tab, from the links the data already has. Nothing linked: no grid, and the tab shows cards. */
  function grid(views: TabView[], n: number, of: string, pairs: [string, string][]): Grid | undefined {
    const rows = views[n].entries;
    const linked = (id: string) => new Set(pairs.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : [])));
    const other = doc.tabs.findIndex((tab, i) => i !== n && tab.id === of);
    // A link to a step counts for the stage that step is in.
    const reach = (id: string) => {
      const got = linked(id);
      if (of === 'stages') for (const [boxId, part] of partOf) if (got.has(part) && byId.get(boxId)?.stage) got.add(partOf.get(`stage ${byId.get(boxId)!.stage}`)!);
      return got;
    };
    const all =
      other >= 0 ? views[other].entries
      : of === 'roles' ? doc.roles.map((r) => partOf.get(`role ${r.id}`)!)
      : of === 'stages' ? stageNames.map((s) => partOf.get(`stage ${s}`)!)
      : of === 'steps' ? order.filter((id) => byId.get(id)!.kind === 'step' || byId.get(id)!.kind === 'decision').map((id) => partOf.get(id)!)
      : [];
    const dots = rows.map((id) => {
      const got = reach(id);
      return { id, on: all.filter((c) => got.has(c)) };
    });
    // Every thing of another tab is a column, so that one nobody has is seen. Of the flow, only what is linked.
    const columns = other >= 0 ? all : all.filter((c) => dots.some((r) => r.on.includes(c)));
    if (!columns.length || !dots.some((r) => r.on.length)) return undefined;
    const groups = [
      { label: t.shared, rows: dots.filter((r) => r.on.length > 1) },
      ...columns.map((c) => ({ label: t.only(parts[c].name), rows: dots.filter((r) => r.on.length === 1 && r.on[0] === c) })),
      { label: t.none, rows: dots.filter((r) => !r.on.length) },
    ].filter((g) => g.rows.length);
    // Headings add nothing over one group, or when each would stand over a single row.
    return { columns, groups: groups.length < 2 || groups.length === rows.length ? [{ label: '', rows: groups.flatMap((g) => g.rows) }] : groups };
  }

  // ---------- the flow ----------
  const nodes: Node[] = [];
  // An end on one of several ways: it stops everything, or only its own way.
  const endText = (id: string) => {
    const on = together.find((b) => b.join !== id && b.ways.some((w) => w.includes(id)));
    return !on ? t.endsHere : on.join ? t.endsAll : t.endsWay;
  };
  const card = (i: Item, inside?: string): Node => ({
    id: i.id,
    ref: partOf.get(i.id)!,
    kind: inside ? 'step' : 'stage',
    stage: inside,
    end: i.kind === 'end',
    title: i.name,
    icon: i.kind === 'start' ? 'queue' : i.kind === 'end' ? 'end' : i.kind === 'decision' ? 'check' : 'work',
    subtitle: i.kind === 'start' ? t.startsHere : i.kind === 'end' ? endText(i.id) : !i.by.length ? '' : i.kind === 'decision' ? t.decides(names(i.by), i.by.length) : inside ? names(i.by) : t.doneBy(names(i.by)),
    fact: '',
    role: roleAt(i.by[0]),
    person: !human(i) ? undefined : i.kind === 'decision' ? 'approve' : 'waits',
    asks: !!i.mayAsk,
    file: i.files.length > 0,
  });
  // A stage is a frame around its boxes. The lines run from box to box.
  for (const id of order) {
    const i = byId.get(id)!;
    const stage = stageOf(i);
    nodes.push(card(i, stage ? `s:${stage}` : undefined));
  }
  for (const name of stageNames) {
    const steps = inStage(name);
    const lead = doc.stages.find((s) => s.name === name)?.lead;
    const who = unique(steps.flatMap((s) => (s.by.length ? s.by : [''])));
    nodes.push({
      id: `s:${name}`,
      ref: partOf.get(`stage ${name}`)!,
      kind: 'stage',
      frame: true,
      title: name,
      icon: 'work',
      subtitle: lead ? t.ledBy(roleName(lead)) : who.length === 1 && who[0] ? t.doneBy(roleName(who[0])) : who.filter(Boolean).length > 1 ? t.takePart(who.filter(Boolean).length) : '',
      room: !lead && who.filter(Boolean).length > 1 ? t.takePartRoom(who.filter(Boolean).length) : undefined,
      // A decision taken in a stage is not one of its steps; a stage of decisions only counts those.
      fact: steps.some((s) => s.kind === 'step') ? t.steps(steps.filter((s) => s.kind === 'step').length) : t.choices(steps.length),
      role: roleAt(lead ?? (who[0] || undefined)),
      // The marks of the steps show on the steps; the header says only that someone may be asked.
      asks: steps.some((s) => s.mayAsk),
    });
  }

  const edges: Edge[] = [];
  const rankIn = new Map(order.map((id, i) => [id, i]));
  for (const l of doc.links) {
    const way = main.has(l) ? 'main' : l.loop || rankIn.get(l.to)! < rankIn.get(l.from)! ? 'back' : 'skip';
    const label = [l.label, l.loop && l.limit ? t.atMost(l.limit) : ''].filter(Boolean).join('\n');
    const same = edges.find((e) => e.source === l.from && e.target === l.to && e.label === label);
    if (same) {
      if (way === 'main') same.way = 'main';
      continue;
    }
    edges.push({ id: `e${edges.length}`, ref: partOf.get(l.from)!, source: l.from, target: l.to, label, when: l.when, way, split: l.split });
  }

  const ids = (keys: string[]) => keys.map((k) => partOf.get(k)!);
  const tabs = extraTabs();
  const people = doc.roles.map((r) => ({
    id: partOf.get(`role ${r.id}`)!,
    does: ids(order.filter((id) => byId.get(id)!.by.includes(r.id) && byId.get(id)!.kind === 'step')),
    decides: ids(order.filter((id) => byId.get(id)!.by.includes(r.id) && byId.get(id)!.kind === 'decision')),
  }));
  const sorted = order.map((id) => byId.get(id)!);
  const decisions = sorted.filter((i) => i.kind === 'decision');
  return {
    blocks: together,
    kinds: [...kinds],
    tabs,
    nodes,
    edges,
    parts,
    people,
    rules: {
      deciders: unique(decisions.map((d) => names(d.by))).map((who) => ({ who: who || (kinds.some((k) => k !== 'person') ? t.nobodyMixed : t.nobody), ids: ids(decisions.filter((d) => names(d.by) === who).map((d) => d.id)) })),
      checks: ids(sorted.filter((i) => i.rules.length).map((i) => i.id)),
      limits: ids(sorted.filter((i) => i.timeLimit).map((i) => i.id)),
      loops: doc.links.filter((l) => l.loop && l.limit).map((l) => ({ id: partOf.get(l.from)!, text: `${l.label ? `${l.label}: ` : ''}${byId.get(l.to)!.name} — ${t.atMost(l.limit!)}` })),
    },
  };
}
