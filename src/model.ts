// Turns a process into what the viewer shows: boxes and lines of the flow, and parts with their connections.
import type { Doc, Item, Link } from './data.ts';
import { t } from './text.ts';

export type Person = 'waits' | 'approve' | 'ask';
export type PartKind = 'start' | 'step' | 'decision' | 'end' | 'stage' | 'role';
export type Group = { label: string; ids: string[]; plain: string[] };
export type Setting = { label: string; text?: string[]; chips?: string[] };
export type Part = { id: string; kind: PartKind; name: string; kindText: string; purpose: string; status?: string; in: Group[]; out: Group[]; settings: Setting[] };
export type Node = { id: string; ref: string; kind: 'stage' | 'step'; stage?: string; end?: boolean; frame?: boolean; title: string; icon: 'queue' | 'work' | 'check' | 'end'; subtitle: string; fact: string; role: number; person?: Person; asks: boolean };
export type Edge = { id: string; ref: string; source: string; target: string; label: string; when: string; way: 'main' | 'back' | 'skip' };
export type Model = { nodes: Node[]; edges: Edge[]; parts: Record<string, Part>; people: { id: string; does: string[]; decides: string[] }[]; rules: { deciders: { who: string; ids: string[] }[]; checks: string[]; limits: string[]; loops: { id: string; text: string }[] } };

/** The normal path: the first way from a start to the first end, taking the lines in the order they were written. */
export function mainPath(doc: Doc): { links: Set<Link>; order: string[] } {
  const starts = doc.items.filter((i) => i.kind === 'start');
  const ends = doc.items.filter((i) => i.kind === 'end');
  const out = (id: string) => doc.links.filter((l) => l.from === id && !l.loop);
  let links: Link[] = [];
  const seen = new Set<string>();
  const find = (id: string, goal: string, path: Link[]): boolean => {
    if (id === goal) return ((links = path), true);
    if (seen.has(id)) return false;
    seen.add(id);
    return out(id).some((l) => find(l.to, goal, [...path, l]));
  };
  if (starts.length && ends.length) ends.some((e) => (seen.clear(), find(starts[0].id, e.id, [])));
  // Every box in reading order: along the lines as written, from the starts.
  const order: string[] = [];
  const done = new Set<string>();
  const walk = (id: string) => {
    if (done.has(id)) return;
    done.add(id);
    order.push(id);
    for (const l of out(id)) walk(l.to);
  };
  for (const i of [...starts, ...doc.items]) walk(i.id);
  return { links: new Set(links), order };
}

const unique = <T,>(list: T[]) => [...new Set(list)];

export function model(doc: Doc): Model {
  const roleName = (id?: string) => doc.roles.find((r) => r.id === id)?.name ?? '';
  const roleAt = (id?: string) => doc.roles.findIndex((r) => r.id === id);
  const byId = new Map(doc.items.map((i) => [i.id, i]));
  const { links: main, order } = mainPath(doc);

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
      status: i.kind === 'decision' ? (i.role ? t.badgeDecide : undefined) : i.needsPerson ? t.badgeAct : undefined,
      settings: [
        ...settings(t.needs, i.inputs),
        ...settings(t.gives, i.outputs),
        ...(i.tools.length ? [{ label: t.tools, chips: i.tools }] : []),
        ...settings(t.rules, i.rules),
        ...settings(t.timeLimit, i.timeLimit ? [i.timeLimit] : []),
        ...settings(t.waits, i.needsPerson && i.kind !== 'decision' ? [t.waitsText] : []),
        ...settings(t.ask, i.mayAsk ? [i.mayAsk] : []),
        ...settings(
          t.then,
          doc.links.filter((l) => l.from === i.id).map((l) => {
            const note = [l.loop && l.limit ? t.atMost(l.limit) : '', l.when].filter(Boolean).join('. ');
            return `${l.label ? `${l.label}: ` : ''}${byId.get(l.to)!.name}${note ? ` (${note})` : ''}`;
          }),
        ),
      ],
    });
  }
  for (const name of stageNames) add(`stage ${name}`, { kind: 'stage', name, kindText: t.kind.stage, purpose: doc.stages.find((s) => s.name === name)?.about ?? '' });
  for (const r of doc.roles) add(`role ${r.id}`, { kind: 'role', name: r.name, kindText: t.kind.role, purpose: r.about });

  // ---------- connections ----------
  for (const i of doc.items) {
    const me = parts[partOf.get(i.id)!];
    const stage = stageOf(i);
    if (stage) {
      put(me.in, t.partOf, partOf.get(`stage ${stage}`)!);
      put(parts[partOf.get(`stage ${stage}`)!].out, t.stageSteps, me.id);
    }
    if (i.role) {
      const role = parts[partOf.get(`role ${i.role}`)!];
      put(me.in, i.kind === 'decision' ? t.decidedBy : t.doneByGroup, role.id);
      put(role.out, i.kind === 'decision' ? t.decidesList : t.does, me.id);
    }
  }
  for (const l of doc.links) {
    const from = parts[partOf.get(l.from)!];
    const to = parts[partOf.get(l.to)!];
    // The outcomes of a decision are the headings of its right side.
    put(from.out, from.kind === 'decision' && l.label ? l.label : t.next, to.id);
    put(to.in, t.previous, from.id);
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

  // ---------- the flow ----------
  const nodes: Node[] = [];
  const card = (i: Item, inside?: string): Node => ({
    id: i.id,
    ref: partOf.get(i.id)!,
    kind: inside ? 'step' : 'stage',
    stage: inside,
    end: i.kind === 'end',
    title: i.name,
    icon: i.kind === 'start' ? 'queue' : i.kind === 'end' ? 'end' : i.kind === 'decision' ? 'check' : 'work',
    subtitle: i.kind === 'start' ? t.startsHere : i.kind === 'end' ? t.endsHere : i.kind === 'decision' ? (i.role ? t.decides(roleName(i.role)) : '') : inside ? roleName(i.role) : i.role ? t.doneBy(roleName(i.role)) : '',
    fact: '',
    role: roleAt(i.role),
    person: i.kind === 'decision' ? (i.role ? 'approve' : undefined) : i.needsPerson ? 'waits' : undefined,
    asks: !!i.mayAsk,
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
    const who = unique(steps.map((s) => s.role));
    nodes.push({
      id: `s:${name}`,
      ref: partOf.get(`stage ${name}`)!,
      kind: 'stage',
      frame: true,
      title: name,
      icon: 'work',
      subtitle: lead ? t.ledBy(roleName(lead)) : who.length === 1 && who[0] ? t.doneBy(roleName(who[0])) : who.filter(Boolean).length > 1 ? t.people(who.filter(Boolean).length) : '',
      // A decision taken in a stage is not one of its steps; a stage of decisions only counts those.
      fact: steps.some((s) => s.kind === 'step') ? t.steps(steps.filter((s) => s.kind === 'step').length) : t.choices(steps.length),
      role: roleAt(lead ?? who[0]),
      // The marks of the steps show on the steps; the header says only that someone may be asked.
      asks: steps.some((s) => s.mayAsk),
    });
  }

  const edges: Edge[] = [];
  const rankIn = new Map(order.map((id, i) => [id, i]));
  for (const l of doc.links) {
    const way = l.loop || rankIn.get(l.to)! < rankIn.get(l.from)! ? 'back' : main.has(l) ? 'main' : 'skip';
    const label = [l.label, l.loop && l.limit ? t.atMost(l.limit) : ''].filter(Boolean).join('\n');
    const same = edges.find((e) => e.source === l.from && e.target === l.to && e.label === label);
    if (same) {
      if (way === 'main') same.way = 'main';
      continue;
    }
    edges.push({ id: `e${edges.length}`, ref: partOf.get(l.from)!, source: l.from, target: l.to, label, when: l.when, way });
  }

  const ids = (keys: string[]) => keys.map((k) => partOf.get(k)!);
  const people = doc.roles.map((r) => ({
    id: partOf.get(`role ${r.id}`)!,
    does: ids(order.filter((id) => byId.get(id)!.role === r.id && byId.get(id)!.kind === 'step')),
    decides: ids(order.filter((id) => byId.get(id)!.role === r.id && byId.get(id)!.kind === 'decision')),
  }));
  const sorted = order.map((id) => byId.get(id)!);
  const decisions = sorted.filter((i) => i.kind === 'decision');
  return {
    nodes,
    edges,
    parts,
    people,
    rules: {
      deciders: unique(decisions.map((d) => roleName(d.role))).map((who) => ({ who: who || t.nobody, ids: ids(decisions.filter((d) => roleName(d.role) === who).map((d) => d.id)) })),
      checks: ids(sorted.filter((i) => i.rules.length).map((i) => i.id)),
      limits: ids(sorted.filter((i) => i.timeLimit).map((i) => i.id)),
      loops: doc.links.filter((l) => l.loop && l.limit).map((l) => ({ id: partOf.get(l.from)!, text: `${l.label ? `${l.label}: ` : ''}${byId.get(l.to)!.name} — ${t.atMost(l.limit!)}` })),
    },
  };
}
