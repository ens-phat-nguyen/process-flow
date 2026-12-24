// Where each box stands and where each line runs. The placing is made for processes:
//  - the normal path goes straight down the middle;
//  - every other box stands beside (on a narrow screen: below) the box that leads to it;
//  - an end that is reached from several places is drawn once for each, so that no line has to travel to it;
//  - the other lines are then routed around the boxes, and lines to the same box join.
import type { Edge, Model, Node, Person } from './model.ts';
import { route, type Port, type Wire } from './route.ts';
import { t } from './text.ts';

export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };
export type Label = Box & { rows: string[] };
/** How the words of one box are set. */
export type Card = { titleRows: string[]; subRows: string[]; /** The badge has a row of its own. */ low: boolean; head: number };
export type PlacedNode = Node & Box & Card & { big: boolean };
export type PlacedEdge = Edge & { points: Point[]; labelBox?: Label };
export type Placed = { nodes: PlacedNode[]; edges: PlacedEdge[]; width: number; height: number; spine: number };

export const FAMILY = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";
let ctx: CanvasRenderingContext2D | undefined;
export const measure = (text: string, font: string) => {
  ctx ??= document.createElement('canvas').getContext('2d')!;
  ctx.font = `${font} ${FAMILY}`;
  return ctx.measureText(text).width;
};

/** Breaks a text into lines. Nothing is cut: a word wider than the box is broken. */
export function wrap(text: string, font: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (measure(joined, font) <= max) {
      line = joined;
      continue;
    }
    if (line) out.push(line);
    line = '';
    for (const c of word) {
      if (line && measure(line + c, font) > max) (out.push(line), (line = ''));
      line += c;
    }
  }
  if (line) out.push(line);
  return out;
}

const ICON = 24;
export const badge = (p?: Person) => (p === 'approve' ? t.badgeDecide : p === 'waits' ? t.badgeAct : '');

const titleFont = (n: Node) => (n.kind === 'step' ? '550 13px' : '600 14px');
const rightOf = (n: Node) => (badge(n.person) ? measure(badge(n.person), '600 12px') + 34 : n.fact ? measure(n.fact, '400 12px') + 8 : 0);
/** The width at which the name and the badge share one line. */
const wanted = (n: Node) => Math.ceil(ICON + measure(n.title, titleFont(n)) + rightOf(n) + 4 + (n.kind === 'step' ? 28 : 32));

/** The size of a box from its words, at a given width. */
function card(n: Node, width: number): Card & { width: number; height: number } {
  const step = n.kind === 'step';
  const room = width - (step ? 24 : 28) - 4;
  const right = rightOf(n);
  // Beside the title when both fit on one line. Otherwise the badge stands on its own row.
  const beside = right > 0 && ICON + measure(n.title, titleFont(n)) + right + 4 <= room;
  const low = !!badge(n.person) && !beside;
  const titleRows = wrap(n.title, titleFont(n), room - ICON - (n.fact ? right : beside ? right : 0));
  const asks = n.asks ? (step ? 22 : measure(t.mayAsk, '400 12px') + 22) : 0;
  const subRows = n.subtitle ? wrap(n.subtitle, '400 12px', room - asks) : [];
  const text = titleRows.length * 19 + (subRows.length || n.asks ? Math.max(1, subRows.length) * 17 + 3 : 0) + (low ? 24 : 0);
  const height = Math.max(step ? 56 : 68, text + (step ? 18 : 24));
  return { titleRows, subRows, low, head: n.frame ? Math.max(62, height - 4) : height, width, height };
}

function labelSize(text: string, max: number) {
  const rows = text.split('\n').flatMap((line) => wrap(line, '550 12px', max));
  return { rows, width: Math.ceil(Math.max(0, ...rows.map((r) => measure(r, '550 12px')))) + 10, height: rows.length * 15 + 4 };
}

type Item = { id: string; node: Node; card: ReturnType<typeof card>; x: number; y: number; row?: number };
type Side = -1 | 1;
/** A box beside the path, with the boxes that hang from it. */
type Tree = { item: Item; kids: Tree[] };

/** The normal path from the top, the trees that hang from each of its boxes, and the lines between them. */
function shape(m: Model) {
  const nodes = m.nodes.filter((n) => !n.frame);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const main = m.edges.filter((e) => e.way === 'main');
  let spine = nodes.filter((n) => main.some((e) => e.source === n.id) && !main.some((e) => e.target === n.id)).slice(0, 1).map((n) => n.id);
  if (!spine.length) spine = nodes.slice(0, 1).map((n) => n.id);
  for (let at = main.find((e) => e.source === spine[0]); at && !spine.includes(at.target); at = main.find((e) => e.source === at!.target)) spine.push(at.target);
  const onSpine = new Set(spine);

  // An end with several ways into it gets a box for each way that is not the normal path.
  const edges = m.edges.map((e) => ({ ...e }));
  const copies: Node[] = [];
  for (const n of nodes.filter((n) => n.end)) {
    const into = edges.filter((e) => e.target === n.id);
    if (into.length < 2) continue;
    into.filter((e) => e.way !== 'main').forEach((e, i) => {
      if (i === 0 && !onSpine.has(n.id)) return;
      const copy = { ...n, id: `${n.id}~${i}` };
      copies.push(copy);
      byId.set(copy.id, copy);
      e.target = copy.id;
    });
  }

  // Every other box hangs from the first box, going down the path, that leads to it.
  const kids = new Map<string, string[]>();
  const taken = new Set(spine);
  const hang = (from: string) => {
    for (const e of edges) {
      if (e.source !== from || taken.has(e.target)) continue;
      taken.add(e.target);
      (kids.get(from) ?? kids.set(from, []).get(from)!).push(e.target);
    }
  };
  const all = [...nodes, ...copies].map((n) => n.id);
  for (const id of spine) {
    const queue = [id];
    for (const at of queue) {
      hang(at);
      queue.push(...(kids.get(at) ?? []).filter((k) => !queue.includes(k)));
    }
  }
  // A box nothing leads to hangs from the end of the path.
  for (const id of all) if (!taken.has(id)) (taken.add(id), (kids.get(spine[spine.length - 1]) ?? kids.set(spine[spine.length - 1], []).get(spine[spine.length - 1])!).push(id), hang(id));
  return { byId, spine, kids, edges };
}

type Shape = ReturnType<typeof shape>;

/** Puts every box in place, for a given choice of side for each tree. */
/** How far a frame reaches left and right of the path. */
type Reach = Map<string, Record<Side, number>>;

function place(m: Model, s: Shape, narrow: boolean, sides: Map<string, Side>, before: Reach = new Map()) {
  const { byId, spine, kids, edges } = s;
  const onSpine = new Set(spine);
  const items = new Map<string, Item>();
  const spineWidth = Math.min(narrow ? 336 : 372, Math.max(narrow ? 320 : 288, ...spine.map((id) => byId.get(id)!).filter((n) => !n.stage).map(wanted)));
  const stepWidth = Math.min(narrow ? 300 : 332, Math.max(narrow ? 280 : 236, ...spine.map((id) => byId.get(id)!).filter((n) => n.stage).map(wanted)));
  const sideWidth = narrow ? 156 : 216;
  for (const [id, n] of byId) {
    const width = onSpine.has(id) ? (n.stage ? stepWidth : spineWidth) : narrow ? sideWidth : Math.min(290, Math.max(sideWidth, wanted(n)));
    items.set(id, { id, node: n, card: card(n, width), x: 0, y: 0, row: onSpine.has(id) ? spine.indexOf(id) : undefined });
  }
  const labels = new Map(edges.filter((e) => e.label).map((e) => [e.id, labelSize(e.label, narrow ? (e.way === 'back' ? 60 : 120) : 112)]));
  // Room between two columns for the words of the lines that run level there.
  const gap = Math.min(146, Math.max(68, ...edges.filter((e) => e.way !== 'main').map((e) => (labels.get(e.id)?.width ?? 0) + 32)));
  const tree = (id: string): Tree => ({ item: items.get(id)!, kids: (kids.get(id) ?? []).filter((k) => !onSpine.has(k)).map(tree) });

  // The stages: each run of boxes of one stage along the path.
  const runs: { stage: Node; from: number; to: number }[] = [];
  spine.forEach((id, i) => {
    const stage = m.nodes.find((n) => n.id === byId.get(id)!.stage);
    if (!stage || !stage.frame) return;
    const last = runs[runs.length - 1];
    if (last && last.stage === stage && last.to === i - 1) last.to = i;
    else if (!runs.some((r) => r.stage === stage)) runs.push({ stage, from: i, to: i });
  });
  const inFrame = (id: string, run: (typeof runs)[number]) => byId.get(id)!.stage === run.stage.id;
    // A frame is as wide as what stands in it, on each side by itself. On a narrow screen it has one width.
  const least = narrow ? Math.max(stepWidth / 2 + 18, 172) : stepWidth / 2 + 32;
  const reach: Reach = new Map(runs.map((r) => [r.stage.id, { [-1]: least, [1]: least }]));

  const bottom: Record<Side, number> = { [-1]: -Infinity, [1]: -Infinity };
  const members = new Map<string, Item[]>(runs.map((r) => [r.stage.id, []]));
  const heads = new Map<string, number>();
  let y = 0;
  let width = 0;
  for (let row = 0; row < spine.length; row++) {
    const item = items.get(spine[row])!;
    const starting = runs.find((r) => r.from === row);
    const inside = runs.find((r) => r.from <= row && r.to >= row);
    const ending = runs.find((r) => r.to === row - 1);
    const mainIn = edges.find((e) => e.way === 'main' && e.target === item.id);
    let top = row ? y + Math.max(40, mainIn && labels.has(mainIn.id) ? labels.get(mainIn.id)!.height + 34 : 0) : 0;
    if (ending) top = Math.max(top, y + 24 + (mainIn && labels.has(mainIn.id) ? 34 : 14));
    // Lines that come back to the path from a side reach it from that side: they need it clear above.
    for (const e of edges) {
      if (e.target !== item.id || onSpine.has(e.source)) continue;
      const side = sides.get(e.source);
      if (side && !narrow) top = Math.max(top, bottom[side] + 22 - item.card.height / 2);
      else if (narrow) top = Math.max(top, Math.max(bottom[-1], bottom[1]) + 30);
    }
    if (narrow) top = Math.max(top, Math.max(bottom[-1], bottom[1]) + 34);
    if (starting) {
      const c = card(starting.stage, least * 2);
      top = Math.max(top, narrow ? Math.max(bottom[-1], bottom[1]) + 30 : -Infinity);
      heads.set(starting.stage.id, top);
      top += c.head + 10;
    }
    item.x = -item.card.width / 2;
    item.y = top;
    y = top + item.card.height;
    if (inside) members.get(inside.stage.id)!.push(item);

    // The trees of this box. Boxes of the same stage stand inside its frame, all others outside it.
    const roots = (kids.get(item.id) ?? []).filter((k) => !onSpine.has(k)).map(tree);
    for (const root of roots) {
      const side = sides.get(root.item.id)!;
      const member = (it: Item) => !!inside && inFrame(it.id, inside);
      const put = (t: Tree, x: number, at: number): number => {
        const it = t.item;
        const w = it.card.width;
        it.x = narrow ? (side < 0 ? -12 - w : 12) : x;
        it.y = at;
        it.row = row;
        const far = Math.abs(side < 0 ? it.x : it.x + w);
        if (member(it)) {
          members.get(inside!.stage.id)!.push(it);
          const r = reach.get(inside!.stage.id)!;
          r[side] = Math.max(r[side], far + (narrow ? 10 : 14));
        } else if (inside && narrow) members.get(inside.stage.id)!.push(it);
        width = Math.max(width, far);
        let end = it.y + it.card.height;
        // The first box that goes on stands below; boxes beside it stand further out. On a narrow screen all below.
        const goesOn = t.kids.filter((k) => !k.item.node.end);
        const down = goesOn[0] ?? (t.kids.length && !edges.some((e) => e.source === it.id && onSpine.has(e.target)) ? t.kids[0] : undefined);
        let below = end;
        if (down) below = put(down, it.x + (w - down.item.card.width) / 2, end + 40);
        let out = it.y;
        let edge = side < 0 ? it.x : it.x + w;
        for (const k of t.kids.filter((k) => k !== down)) {
          if (narrow) below = put(k, 0, below + 36);
          else out = put(k, side < 0 ? edge - gap - k.item.card.width : edge + gap, out) + 20;
        }
        return Math.max(end, below, out - 20);
      };
      // Level with the box it comes from; on a narrow screen under it.
      const level = item.y + (item.card.height - root.item.card.height) / 2;
      const start = narrow ? Math.max(y + 52, bottom[side] + 26) : Math.max(level, bottom[side] + 22);
      // A box that is not of the stage stands outside its frame.
      let near = item.card.width / 2 + gap;
      if (inside && !member(root.item)) near = Math.max(near, (before.get(inside.stage.id)?.[side] ?? least) + gap * 0.6);
      bottom[side] = put(root, side < 0 ? -near - root.item.card.width : near, start);
    }
    // On a narrow screen the next box of the path comes after the boxes below this one.
  }

  // The frames.
  const frames = runs.map((r) => {
    const list = members.get(r.stage.id)!;
    const sides = reach.get(r.stage.id)!;
    const top = heads.get(r.stage.id)!;
    const c = card(r.stage, sides[-1] + sides[1]);
    const end = Math.max(...list.map((i) => i.y + i.card.height)) + 18;
    width = Math.max(width, sides[-1], sides[1]);
    return { ...r.stage, ...c, x: -sides[-1], y: top, height: end - top, big: true };
  });
  width = Math.max(width, spineWidth / 2);
  const height = Math.max(...[...items.values()].map((i) => i.y + i.card.height), ...frames.map((f) => f.y + f.height));
  return { items, frames, labels, width, height, reach };
}

/** Routes the lines of one placing and says how good it is. Less is better. */
function draw(m: Model, s: Shape, narrow: boolean, sides: Map<string, Side>) {
  // Twice: the first time says how far each frame reaches, for the boxes that must stay outside.
  const p = place(m, s, narrow, sides, place(m, s, narrow, sides).reach);
  const frameOf = (id: string) => p.frames.find((f) => f.id === p.items.get(id)!.node.stage);
  const wires: Wire[] = [];
  const fixed = new Map<string, Point[]>();
  // The words of the normal path sit in its gap; the words of other lines keep clear of them.
  const written = new Map<string, Label>();
  for (const e of s.edges) {
    const a = p.items.get(e.source)!;
    const b = p.items.get(e.target)!;
    if (e.way === 'main' && a.row !== undefined && b.row !== undefined) {
      // The normal path stops at the frame of a stage and starts again from it, as in the viewer.
      const fa = frameOf(e.source);
      const fb = frameOf(e.target);
      // It leaves the box itself, not the frame, so that the eye can follow it from a decision.
      const from = a.y + a.card.height;
      const to = fb && fa !== fb ? fb.y : b.y;
      fixed.set(e.id, [{ x: 0, y: from }, { x: 0, y: to }]);
      const size = p.labels.get(e.id);
      if (size) written.set(e.id, { ...size, x: -size.width / 2, y: narrow || (fa && fa !== fb) ? from + 9 : Math.max(from + 4, (from + to - size.height) / 2) });
      continue;
    }
    wires.push({ id: e.id, from: box(a), to: box(b), target: e.target.split('~')[0], source: e.source, label: p.labels.get(e.id) });
  }
  const boxes = [...p.items.values()].map(box);
  // No line and no words go over the name, the count or the people line of a stage. The middle of a
  // header stays open.
  const solid = p.frames.flatMap((f) => {
    const left = 48 + Math.max(...f.titleRows.map((r) => measure(r, '600 14px')), ...f.subRows.map((r) => measure(r, '400 12px')));
    const right = 22 + Math.max(f.fact ? measure(f.fact, '400 12px') : 0, f.asks ? measure(t.mayAsk, '400 12px') + 18 : 0);
    const part = (x: number, width: number) => ({ x, y: f.y, width: Math.min(f.width, width), height: f.head });
    return [part(f.x, left), part(f.x + f.width - Math.min(f.width, right), right)];
  });
  const limit = narrow ? Math.max(188, p.width + 12) : Infinity;
  const routed = route(boxes, solid, [...fixed.values()], [...written.values()], wires, { limit, narrow });
  // Boxes that hang from one box of the path belong on both sides of it, not in a pile on one.
  let lopsided = 0;
  for (const id of s.spine) {
    const roots = (s.kids.get(id) ?? []).filter((k) => !s.spine.includes(k));
    lopsided += Math.max(0, Math.abs(roots.reduce((sum, k) => sum + sides.get(k)!, 0)) - (roots.length % 2));
  }
  return { ...p, fixed, written, ...routed, cost: routed.cost + lopsided * 250 + (narrow ? 0 : p.width * 0.4) + p.height * 0.3 };
}

const box = (i: Item) => ({ x: i.x, y: i.y, width: i.card.width, height: i.card.height });

/**
 * The best drawing found. Each tree may stand left or right of the path: start with them in turn, then
 * move one at a time while that makes the drawing better.
 */
export async function layout(m: Model, narrow = false): Promise<Placed> {
  const s = shape(m);
  const roots = s.spine.flatMap((id) => (s.kids.get(id) ?? []).filter((k) => !s.spine.includes(k)));
  let sides = new Map<string, Side>();
  let count = 0;
  for (const r of roots) sides.set(r, s.byId.get(r)!.end ? (count % 2 ? 1 : -1) : count++ % 2 ? -1 : 1);
  // Everything in one tree stands on the side of its root.
  const spread = (map: Map<string, Side>) => {
    const all = new Map(map);
    const walk = (id: string, side: Side) => (all.set(id, side), (s.kids.get(id) ?? []).forEach((k) => walk(k, side)));
    for (const r of roots) walk(r, map.get(r)!);
    return all;
  };
  let best = draw(m, s, narrow, spread(sides));
  const started = Date.now();
  for (let pass = 0, better = true; better && pass < 3; pass++) {
    better = false;
    for (const r of roots) {
      if (Date.now() - started > 2500) break;
      const flipped = new Map(sides).set(r, -sides.get(r)! as Side);
      const next = draw(m, s, narrow, spread(flipped));
      if (next.cost < best.cost - 1) ((best = next), (sides = flipped), (better = true));
    }
  }

  const xs = [...best.fixed.values(), ...best.paths.values()].flat().map((q) => q.x);
  const boxes = [...[...best.items.values()].map(box), ...best.frames, ...best.places.values()];
  const half = Math.max(...boxes.flatMap((b) => [-b.x, b.x + b.width]), ...xs.map(Math.abs));
  const move = (q: Point) => ({ x: q.x + half, y: q.y });
  const nodes: PlacedNode[] = [
    ...best.frames.map((f) => ({ ...f, ...move(f) })),
    ...[...best.items.values()].map((i) => ({ ...i.node, ...i.card, big: false, id: i.id, ...move(i) })),
  ];
  const edges = s.edges.map((e) => {
    const points = (best.fixed.get(e.id) ?? best.paths.get(e.id)!).map(move);
    const size = best.labels.get(e.id);
    const at = best.written.get(e.id);
    const labelBox: Label | undefined = at ? { ...at, ...move(at) } : size ? { ...size, ...move(best.places.get(e.id)!) } : undefined;
    return { ...e, points, labelBox };
  });
  return { nodes, edges, width: half * 2, height: best.height, spine: half };
}

export type { Port };
