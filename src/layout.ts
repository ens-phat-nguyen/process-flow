// Where each box stands and where each line runs. The placing is made for processes:
//  - the normal path goes straight down the middle;
//  - every other box stands beside (on a narrow screen: below) the box that leads to it;
//  - an end that is reached from several places is drawn once for each, so that no line has to travel to it;
//  - the other lines are then routed around the boxes, and lines to the same box join.
import type { Edge, Model, Node, Person } from './model.ts';
import type { Block } from './parallel.ts';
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

/** Ways that run together, already drawn: the drawing around them treats them as one box. */
type Whole = Node & { size?: { width: number; height: number }; group?: Drawn };
/** The drawing of one such group, from its own top left corner. `top` and `bottom` are its bars. */
type Drawn = { nodes: PlacedNode[]; edges: PlacedEdge[]; top: PlacedNode; bottom?: PlacedNode; width: number; height: number };

const titleFont = (n: Node) => (n.kind === 'step' ? '550 13px' : '600 14px');
const rightOf = (n: Node) => (badge(n.person) ? measure(badge(n.person), '600 12px') + 34 : n.fact ? measure(n.fact, '400 12px') + 8 : 0);
/** The width at which the name and the badge share one line. */
const wanted = (n: Node) => Math.ceil(ICON + measure(n.title, titleFont(n)) + rightOf(n) + 4 + (n.kind === 'step' ? 28 : 32));

/** The size of a box from its words, at a given width. */
function card(n: Node, width: number): Card & { width: number; height: number } {
  const whole = (n as Whole).size;
  if (whole) return { titleRows: [], subRows: [], low: false, head: whole.height, ...whole };
  const step = n.kind === 'step';
  const room = width - (step ? 24 : 28) - 4;
  const right = rightOf(n);
  // Beside the title when both fit on one line. Otherwise the badge stands on its own row.
  const beside = right > 0 && ICON + measure(n.title, titleFont(n)) + right + 4 <= room;
  const low = !!badge(n.person) && !beside;
  const titleRows = wrap(n.title, titleFont(n), room - ICON - (n.fact ? right : beside ? right : 0));
  const asks = n.asks ? (step ? 22 : measure(t.mayAsk, '400 12px') + 22) : 0;
  const file = n.file ? 22 : 0;
  const subRows = n.subtitle ? wrap(n.subtitle, '400 12px', room - asks - file) : [];
  const text = titleRows.length * 19 + (subRows.length || n.asks || n.file ? Math.max(1, subRows.length) * 17 + 3 : 0) + (low ? 24 : 0);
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
/** How far the frames of a run of the path reach left and right of it, by the row where the run starts. */
type Reach = Map<number, Record<Side, number>>;
type Frame = { id: string; stage: Node; x: number; y: number; width: number; bottom: number };
type Run = { stage: Node; from: number; to: number };
/** The boxes of one stage that hang together beside the path, and what leads out of them to other stages. */
type Group = { items: Item[]; others: { tree: Tree; from: Item; below: boolean }[] };

function place(m: Model, s: Shape, narrow: boolean, sides: Map<string, Side>, before: Reach = new Map(), tight = false) {
  const { byId, spine, kids, edges } = s;
  const onSpine = new Set(spine);
  const items = new Map<string, Item>();
  const plain = spine.map((id) => byId.get(id)!).filter((n) => !(n as Whole).size);
  // On one of several ways side by side, the boxes are narrower.
  const spineWidth = Math.min(narrow ? 336 : tight ? 250 : 372, Math.max(narrow ? 320 : tight ? 210 : 288, ...plain.filter((n) => !n.stage).map(wanted)));
  const stepWidth = Math.min(narrow ? 300 : tight ? 230 : 332, Math.max(narrow ? 280 : tight ? 190 : 236, ...plain.filter((n) => n.stage).map(wanted)));
  const sideWidth = narrow ? 156 : tight ? 160 : 216;
  for (const [id, n] of byId) {
    const width = onSpine.has(id) ? (n.stage ? stepWidth : spineWidth) : narrow ? sideWidth : Math.min(290, Math.max(sideWidth, wanted(n)));
    items.set(id, { id, node: n, card: card(n, width), x: 0, y: 0, row: onSpine.has(id) ? spine.indexOf(id) : undefined });
  }
  const labels = new Map(edges.filter((e) => e.label).map((e) => [e.id, labelSize(e.label, narrow ? (e.way === 'back' ? 60 : 120) : 112)]));
  // Room between two columns for the words of the lines that run level there.
  const gap = Math.min(146, Math.max(68, ...edges.filter((e) => e.way !== 'main').map((e) => (labels.get(e.id)?.width ?? 0) + 32)));
  /** The room between two boxes side by side. A way there and a way back have their words one after the other. */
  const across = (a: string, b: string) => {
    const [there, back] = [[a, b], [b, a]].map(([from, to]) => Math.max(0, ...edges.filter((e) => e.source === from && e.target === to).map((e) => labels.get(e.id)?.width ?? 0)));
    return there && back ? Math.max(gap, there + back + 40) : gap;
  };
  const tree = (id: string): Tree => ({ item: items.get(id)!, kids: (kids.get(id) ?? []).filter((k) => !onSpine.has(k)).map(tree) });
  const stageNode = (id?: string) => m.nodes.find((n) => n.frame && n.id === id);
  /** The room between a box and the one under it that it leads to: enough for the words on the way. */
  const drop = (from: string, to: string) => Math.max(40, ...edges.filter((e) => (e.source === from && e.target === to) || (e.source === to && e.target === from)).map((e) => (labels.get(e.id)?.height ?? 0) + 26));

  // The stages along the path: each run of boxes of one stage. A stage met again gets a frame again.
  const runs: Run[] = [];
  spine.forEach((id, i) => {
    const stage = stageNode(byId.get(id)!.stage);
    if (!stage) return;
    const last = runs[runs.length - 1];
    if (last && last.stage === stage && last.to === i - 1) last.to = i;
    else runs.push({ stage, from: i, to: i });
  });
  // A frame is as wide as what stands in it, on each side by itself. On a narrow screen it has one width.
  const least = narrow ? Math.max(stepWidth / 2 + 18, 172) : stepWidth / 2 + 32;
  // A group of ways inside a stage widens its frame.
  const wide = (run: Run) => Math.max(least, ...spine.slice(run.from, run.to + 1).map((id) => ((byId.get(id) as Whole).size?.width ?? 0) / 2 + 14));
  const reach: Reach = new Map(runs.map((r) => [r.from, { [-1]: wide(r), [1]: wide(r) }]));
  const widthOf = (r: Run) => before.get(r.from) ?? reach.get(r.from)!;

  // What stands already, and may not be covered: every box beside the path and every finished frame.
  const taken: Box[] = [];
  /** The first height at or below `y` where all of these, given from that height, are free. */
  const free = (boxes: Box[], y: number, room = 16) => {
    for (let moved = true; moved; ) {
      moved = false;
      for (const b of boxes)
        for (const o of taken)
          if (b.x < o.x + o.width + 8 && o.x < b.x + b.width + 8 && y + b.y < o.y + o.height + room && o.y < y + b.y + b.height + room) ((y = o.y + o.height + room - b.y), (moved = true));
    }
    return y;
  };

  const frames: Frame[] = [];
  const seen = new Map<string, number>();
  const frame = (stage: Node, x: number, y: number, width: number): Frame => {
    const n = (seen.get(stage.id) ?? 0) + 1;
    seen.set(stage.id, n);
    const f = { id: n > 1 ? `${stage.id}#${n}` : stage.id, stage, x, y, width, bottom: y };
    frames.push(f);
    return f;
  };
  // On a wide screen an end does not stretch its frame: it may hang below it. `settle` sees to it that the
  // frame's edge does not then run through the end.
  const hanging = new Map<Frame, Item[]>();
  const inside = (f: Frame, it: Item) => {
    if (it.node.end && !narrow) return void (hanging.get(f) ?? hanging.set(f, []).get(f)!).push(it);
    it.node = { ...it.node, stage: f.id };
    f.bottom = Math.max(f.bottom, it.y + it.card.height + 18);
  };
  const settle = (f: Frame) => {
    for (const it of (hanging.get(f) ?? []).sort((a, b) => a.y - b.y))
      if (it.y < f.bottom + 8 && it.x < f.x + f.width && it.x + it.card.width > f.x) ((it.node = { ...it.node, stage: f.id }), (f.bottom = Math.max(f.bottom, it.y + it.card.height + 18)));
      else taken.push({ x: it.x, y: it.y, width: it.card.width, height: it.card.height });
  };

  const bottom: Record<Side, number> = { [-1]: -Infinity, [1]: -Infinity };
  // An end has no stage: it stays with the box before it, also inside that box's frame.
  const same = (a: Node, b: Node) => (a.stage ?? '') === (b.stage ?? '') || !!b.end;

  /** Lays out one tree as far as it stays in its stage, its first box at height 0 and next to the line x = 0. */
  const group = (root: Tree, side: Side): Group => {
    const out: Group = { items: [], others: [] };
    const put = (t: Tree, x: number, at: number): number => {
      const it = t.item;
      const w = it.card.width;
      it.x = narrow ? (side < 0 ? -12 - w : 12) : x;
      it.y = at;
      out.items.push(it);
      const end = at + it.card.height;
      const mine = t.kids.filter((k) => same(root.item.node, k.item.node));
      // The first box that goes on stands below; boxes beside it stand further out. On a narrow screen all below.
      const first = t.kids.find((k) => !k.item.node.end) ?? (t.kids.length && !edges.some((e) => e.source === it.id && onSpine.has(e.target)) ? t.kids[0] : undefined);
      for (const k of t.kids) if (!mine.includes(k)) out.others.push({ tree: k, from: it, below: k === first });
      const down = first && mine.includes(first) ? first : undefined;
      let below = end;
      if (down) below = put(down, it.x + (w - down.item.card.width) / 2, end + drop(it.id, down.item.id));
      let next = at;
      const edge = side < 0 ? it.x : it.x + w;
      for (const k of mine.filter((k) => k !== down)) {
        if (narrow) below = put(k, 0, below + drop(it.id, k.item.id));
        else next = put(k, side < 0 ? edge - across(it.id, k.item.id) - k.item.card.width : edge + across(it.id, k.item.id), next) + 20;
      }
      return Math.max(end, below, next - 20);
    };
    put(root, side < 0 ? -root.item.card.width : 0, 0);
    return out;
  };
  /** How far from the path the boxes of a group reach, once it stands `near` away from it. */
  const extent = (g: Group, side: Side) => Math.max(...g.items.filter((i) => narrow || !i.node.end).map((i) => (side < 0 ? -i.x : i.x + i.card.width)));
  const shift = (g: Group, x: number, y: number) => g.items.forEach((i) => ((i.x += x), (i.y += y)));
  const after = (tree: Tree, from: Item, below: boolean, side: Side, outer: number, end: number, near: number) =>
    narrow ? beside(tree, side, end + drop(from.id, tree.item.id), 0) : beside(tree, side, below ? end + drop(from.id, tree.item.id) : from.y + (from.card.height - tree.item.card.height) / 2, below ? near : outer + across(from.id, tree.item.id));

  /** Puts a tree beside the path, with a frame of its own when its boxes are of a stage. Returns its end. */
  function beside(root: Tree, side: Side, start: number, near: number): number {
    const g = group(root, side);
    const stage = stageNode(root.item.node.stage);
    const pad = stage ? (narrow ? 8 : 14) : 0;
    if (!narrow) shift(g, side * (near + pad), 0);
    const xs = g.items.flatMap((i) => [i.x, i.x + i.card.width]);
    let [from, to] = [Math.min(...xs) - pad, Math.max(...xs) + pad];
    // A frame is wide enough for its name; it grows away from the path.
    if (stage && !narrow && to - from < 236) side < 0 ? (from = to - 236) : (to = from + 236);
    const head = stage ? card(stage, to - from).head : 0;
    const rise = stage ? head + 14 : 0;
    shift(g, 0, rise);
    const height = Math.max(...g.items.map((i) => i.y + i.card.height)) + (stage ? 18 : 0);
    const y = free(stage ? [{ x: from, y: 0, width: to - from, height }] : g.items.map((i) => ({ x: i.x, y: i.y, width: i.card.width, height: i.card.height })), start);
    shift(g, 0, y);
    const end = y + height;
    if (stage) {
      const f = frame(stage, from, y, to - from);
      g.items.forEach((i) => inside(f, i));
      settle(f);
      taken.push({ x: from, y, width: to - from, height: f.bottom - y });
    } else taken.push(...g.items.map((i) => ({ x: i.x, y: i.y, width: i.card.width, height: i.card.height })));
    const outer = Math.max(Math.abs(from), Math.abs(to));
    bottom[side] = Math.max(bottom[side], end);
    let last = end;
    for (const o of g.others) last = Math.max(last, after(o.tree, o.from, o.below, side, outer, last, near));
    return last;
  }

  let y = 0;
  let open: Frame | undefined;
  /** The lowest edge of the last finished frame of the path. */
  let floor = -Infinity;
  const close = () => {
    if (!open) return;
    settle(open);
    taken.push({ x: open.x, y: open.y, width: open.width, height: open.bottom - open.y });
    floor = open.bottom;
    open = undefined;
  };
  for (let row = 0; row < spine.length; row++) {
    const item = items.get(spine[row])!;
    const run = runs.find((r) => r.from <= row && r.to >= row);
    const ending = runs.find((r) => r.to === row - 1);
    const mainIn = edges.find((e) => e.way === 'main' && e.target === item.id);
    let top = row ? y + Math.max(40, mainIn && labels.has(mainIn.id) ? labels.get(mainIn.id)!.height + 34 : 0) : 0;
    if (ending) top = Math.max(top, y + 24 + (mainIn && labels.has(mainIn.id) ? 34 : 14));
    // A way straight back to the box above has its words in this gap: the gap holds them.
    for (const e of edges) if (e.way !== 'main' && labels.has(e.id) && row && [e.source, e.target].includes(item.id) && [e.source, e.target].includes(spine[row - 1])) top = Math.max(top, y + labels.get(e.id)!.height + 30);
    // Lines that come back to the path from a side reach it from that side: they need it clear above.
    for (const e of edges) {
      if (e.target !== item.id || onSpine.has(e.source)) continue;
      const side = sides.get(e.source);
      if (side && !narrow) top = Math.max(top, bottom[side] + 22 - item.card.height / 2);
      else if (narrow) top = Math.max(top, Math.max(bottom[-1], bottom[1]) + 30);
    }
    if (narrow) top = Math.max(top, Math.max(bottom[-1], bottom[1]) + 34);
    if (!run || !open) top = Math.max(top, floor + 14);
    item.x = -item.card.width / 2;
    if (run && !open) {
      // The frame starts, or starts again after boxes of other stages that had to stand in between.
      const w = widthOf(run);
      const width = w[-1] + w[1];
      const head = card(run.stage, width).head;
      top = free([{ x: -w[-1], y: 0, width, height: head + 10 + item.card.height + 18 }], top);
      open = frame(run.stage, -w[-1], top, width);
      top += head + 10;
    } else if (!run) top = free([{ x: item.x, y: 0, width: item.card.width, height: item.card.height }], top);
    item.y = top;
    y = top + item.card.height;
    if (run) inside(open!, item);

    // The trees of this box. Boxes of the same stage stand inside its frame, all others outside it.
    const roots = (kids.get(item.id) ?? []).filter((k) => !onSpine.has(k)).map(tree);
    const later: (() => void)[] = [];
    const out = (root: Tree, side: Side, from: Item, below: boolean, level: number) => {
      let near = item.card.width / 2 + across(from.id, root.item.id);
      if (run) near = Math.max(near, widthOf(run)[side] + gap * 0.6);
      const lower = () => Math.max(narrow ? y + Math.max(52, drop(from.id, root.item.id)) : level, bottom[side] + (narrow ? 26 : 22));
      if (run && narrow) later.push(() => beside(root, side, lower(), 0));
      else beside(root, side, lower(), near);
    };
    for (const root of roots) {
      const side = sides.get(root.item.id)!;
      // Level with the box it comes from; on a narrow screen under it.
      const level = item.y + (item.card.height - root.item.card.height) / 2;
      const member = !!run && (root.item.node.stage === run.stage.id || (narrow && !!root.item.node.end));
      if (!member) {
        out(root, side, item, false, level);
        continue;
      }
      const g = group(root, side);
      if (!narrow) shift(g, side * (item.card.width / 2 + across(item.id, root.item.id)), 0);
      const height = Math.max(...g.items.map((i) => i.y + i.card.height));
      const at = free(g.items.map((i) => ({ x: i.x, y: i.y, width: i.card.width, height: i.card.height })), Math.max(narrow ? y + Math.max(52, drop(item.id, root.item.id)) : level, bottom[side] + (narrow ? 26 : 22)));
      shift(g, 0, at);
      const r = reach.get(run!.from)!;
      r[side] = Math.max(r[side], extent(g, side) + (narrow ? 10 : 14));
      g.items.forEach((i) => inside(open!, i));
      bottom[side] = at + height;
      for (const o of g.others) out(o.tree, side, o.from, o.below, o.from.y + (o.from.card.height - o.tree.item.card.height) / 2);
    }
    if (later.length) {
      close();
      later.forEach((put) => put());
    } else if (run && run.to === row) close();
    // On a narrow screen the next box of the path comes after the boxes below this one.
  }

  const placed = frames.map((f) => {
    // A stage drawn in several frames: each counts what stands in it.
    const mine = [...items.values()].filter((i) => i.node.stage === f.id && !i.node.end);
    const steps = mine.reduce((n, i) => n + ((i.node as Whole).group?.nodes.filter((x) => x.icon === 'work' && !x.big && !x.bar).length ?? Number(i.node.icon === 'work')), 0);
    const stage = frames.filter((o) => o.stage === f.stage).length > 1 ? { ...f.stage, fact: steps ? t.steps(steps) : t.choices(mine.length) } : f.stage;
    const c = card(stage, f.width);
    return { ...stage, ...c, id: f.id, x: f.x, y: f.y, width: f.width, height: f.bottom - f.y, big: true };
  });
  const all = [...items.values(), ...placed.map((f) => ({ x: f.x, y: f.y, card: f }))];
  const width = Math.max(spineWidth / 2, ...all.flatMap((b) => [Math.abs(b.x), Math.abs(b.x + b.card.width)]));
  const height = Math.max(...all.map((b) => b.y + b.card.height));
  return { items, frames: placed, labels, width, height, reach };
}

/** Routes the lines of one placing and says how good it is. Less is better. */
function draw(m: Model, s: Shape, narrow: boolean, sides: Map<string, Side>, cross: Edge[], tight: boolean) {
  // Twice: the first time says how far each frame reaches, for the boxes that must stay outside.
  const p = place(m, s, narrow, sides, place(m, s, narrow, sides, new Map(), tight).reach, tight);
  // The groups of ways move to where their box stands.
  const inner: PlacedNode[] = [];
  const drawn: PlacedEdge[] = [];
  const bars = new Map<string, { top: PlacedNode; bottom: PlacedNode }>();
  for (const it of p.items.values()) {
    const g = (it.node as Whole).group;
    if (!g) continue;
    const move = <T extends Point>(q: T): T => ({ ...q, x: q.x + it.x, y: q.y + it.y });
    const stage = it.node.stage;
    for (const n of g.nodes) inner.push(move(stage && !n.stage && !n.big ? { ...n, stage } : n));
    for (const e of g.edges) drawn.push({ ...e, points: e.points.map(move), labelBox: e.labelBox && move(e.labelBox) });
    bars.set(it.id, { top: move(g.top), bottom: move(g.bottom ?? g.top) });
  }
  const at = new Map(inner.map((n) => [n.id, n]));
  const rect = (id: string): Box => at.get(id) ?? box(p.items.get(id)!);
  const frameOf = (id: string) => p.frames.find((f) => f.id === p.items.get(id)!.node.stage);
  const wires: Wire[] = [];
  const fixed = new Map<string, Point[]>();
  // The words of the normal path sit in its gap; the words of other lines keep clear of them.
  const written = new Map<string, Label>();
  for (const e of s.edges) {
    const a = p.items.get(e.source)!;
    const b = p.items.get(e.target)!;
    // A line into or out of a group of ways meets its bar.
    const source = bars.get(e.source)?.bottom ?? box(a);
    const target = bars.get(e.target)?.top ?? box(b);
    if (e.way === 'main' && a.row !== undefined && b.row !== undefined) {
      // The normal path stops at the frame of a stage and starts again from it, as in the viewer.
      const fa = frameOf(e.source);
      const fb = frameOf(e.target);
      // It leaves the box itself, not the frame, so that the eye can follow it from a decision.
      const from = source.y + source.height;
      const to = fb && fa !== fb ? fb.y : b.y;
      fixed.set(e.id, [{ x: 0, y: from }, { x: 0, y: to }]);
      const size = p.labels.get(e.id);
      if (size) written.set(e.id, { ...size, x: -size.width / 2, y: narrow || (fa && fa !== fb) ? from + 9 : Math.max(from + 4, (from + to - size.height) / 2) });
      continue;
    }
    wires.push({ id: e.id, from: source, to: target, target: e.target.split('~')[0], source: e.source, label: p.labels.get(e.id) });
  }
  // Ways back that lead into or out of a group.
  for (const e of cross) wires.push({ id: e.id, from: rect(e.source), to: rect(e.target), target: e.target, source: e.source, label: e.label ? labelSize(e.label, narrow ? 60 : 112) : undefined });
  const boxes = [...[...p.items.values()].filter((i) => !(i.node as Whole).group).map(box), ...inner.filter((n) => !n.big)];
  // No line and no words go over the name, the count or the people line of a stage. The middle of a
  // header stays open.
  const solid = p.frames.flatMap((f) => {
    const left = 48 + Math.max(...f.titleRows.map((r) => measure(r, '600 14px')), ...(f.room ? [f.room] : f.subRows).map((r) => measure(r, '400 12px')));
    const right = 22 + Math.max(f.fact ? measure(f.fact, '400 12px') : 0, f.asks ? measure(t.mayAsk, '400 12px') + 18 : 0);
    const part = (x: number, width: number) => ({ x, y: f.y, width: Math.min(f.width, width), height: f.head });
    return [part(f.x, left), part(f.x + f.width - Math.min(f.width, right), right)];
  });
  const limit = narrow ? Math.max(188, p.width + 12) : Infinity;
  for (const n of inner) if (n.big) solid.push({ x: n.x, y: n.y, width: n.width, height: n.head });
  // On one of several ways there is little room: no other line may run through the words of the usual one.
  if (tight) solid.push(...written.values());
  const routed = route(boxes, solid, [...fixed.values(), ...drawn.map((e) => e.points)], [...written.values(), ...drawn.flatMap((e) => (e.labelBox ? [e.labelBox] : []))], wires, { limit, narrow });
  // Boxes that hang from one box of the path belong on both sides of it, not in a pile on one.
  let lopsided = 0;
  for (const id of s.spine) {
    const roots = (s.kids.get(id) ?? []).filter((k) => !s.spine.includes(k));
    lopsided += Math.max(0, Math.abs(roots.reduce((sum, k) => sum + sides.get(k)!, 0)) - (roots.length % 2));
  }
  return { ...p, inner, drawn, bars, fixed, written, ...routed, cost: routed.cost + lopsided * 250 + (narrow ? 0 : p.width * 0.4) + p.height * 0.3 };
}

const box = (i: Item) => ({ x: i.x, y: i.y, width: i.card.width, height: i.card.height });

/**
 * The best drawing found. Each tree may stand left or right of the path: start with them in turn, then
 * move one at a time while that makes the drawing better.
 */
function solve(m: Model, narrow: boolean, cross: Edge[], tight: boolean): Placed {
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
  let best = draw(m, s, narrow, spread(sides), cross, tight);
  const started = Date.now();
  for (let pass = 0, better = true; better && pass < 3; pass++) {
    better = false;
    for (const r of roots) {
      if (Date.now() - started > 2500) break;
      const flipped = new Map(sides).set(r, -sides.get(r)! as Side);
      const next = draw(m, s, narrow, spread(flipped), cross, tight);
      if (next.cost < best.cost - 1) ((best = next), (sides = flipped), (better = true));
    }
  }

  const xs = [...best.fixed.values(), ...best.paths.values(), ...best.drawn.map((e) => e.points)].flat().map((q) => q.x);
  const items = [...best.items.values()].filter((i) => !(i.node as Whole).group);
  const boxes = [...items.map(box), ...best.inner, ...best.frames, ...best.places.values()];
  const half = Math.max(...boxes.flatMap((b) => [-b.x, b.x + b.width]), ...xs.map(Math.abs));
  const move = <T extends Point>(q: T): T => ({ ...q, x: q.x + half });
  const nodes: PlacedNode[] = [
    ...best.frames.map(move),
    ...best.inner.map(move),
    ...items.map((i) => move({ ...i.node, ...i.card, big: false, id: i.id, x: i.x, y: i.y })),
  ];
  const edges: PlacedEdge[] = [...s.edges, ...cross].map((e) => {
    const points = (best.fixed.get(e.id) ?? best.paths.get(e.id)!).map(move);
    const size = best.labels.get(e.id) ?? (e.label ? labelSize(e.label, narrow ? 60 : 112) : undefined);
    const at = best.written.get(e.id) ?? best.places.get(e.id);
    const labelBox: Label | undefined = size && at ? move({ ...size, ...at }) : undefined;
    return { ...e, source: best.bars.get(e.source)?.bottom.id ?? e.source, target: best.bars.get(e.target)?.top.id ?? e.target, points, labelBox };
  });
  edges.push(...best.drawn.map((e) => ({ ...e, points: e.points.map(move), labelBox: e.labelBox && move(e.labelBox) })));
  return { nodes, edges, width: half * 2, height: best.height, spine: half };
}

export async function layout(m: Model, narrow = false): Promise<Placed> {
  return together(m, narrow, false);
}

export type { Port };

const BAR = 34;

/**
 * Ways that start together are drawn first, each like a small process of its own, then placed as one box:
 * side by side under one bar (on a narrow screen one under another, between two rails), with a second bar
 * under them where the work waits for all.
 */
function together(m: Model, narrow: boolean, tight: boolean): Placed {
  // The outermost groups: those not on a way of another group.
  const outer = m.blocks.filter((b) => !m.blocks.some((o) => o !== b && o.ways.some((w) => w.includes(b.source))));
  if (!outer.length) return solve(m, narrow, [], tight);
  const boxes = m.nodes.filter((n) => !n.frame);
  let nodes = [...m.nodes];
  let edges = [...m.edges];
  const cross: Edge[] = [];
  for (const b of outer) {
    const id = `together:${b.key}`;
    const within = new Set(b.ways.flat());
    // One stage around all of them is one frame around the group. Otherwise each way has its own frames.
    const stages = new Set(boxes.filter((n) => within.has(n.id) && !n.end).map((n) => n.stage));
    const shared = stages.size === 1 ? [...stages][0] : undefined;
    const group = drawGroup(m, b, narrow, shared);
    const into = m.edges.find((e) => e.split === b.key)!;
    const whole: Whole = { id, ref: into.ref, kind: 'step', stage: shared, title: '', icon: 'check', subtitle: '', fact: '', role: -1, asks: false, size: { width: group.width, height: group.height }, group };
    // An end that is also reached from outside keeps a box of its own there.
    const stays = (n: string) => edges.some((e) => e.target === n && !within.has(e.source) && e.split !== b.key);
    nodes = nodes.filter((n) => n.frame || !within.has(n.id) || (!!n.end && stays(n.id)));
    const left = new Set(nodes.map((n) => n.id));
    const next: Edge[] = [{ ...into, id: `in:${b.key}`, target: id, split: undefined }];
    if (b.join) next.push({ id: `out:${b.key}`, ref: into.ref, source: id, target: b.join, label: '', when: '', way: into.way === 'main' ? 'main' : 'skip' });
    for (const e of edges) {
      if (e.split === b.key) continue;
      const [from, to] = [within.has(e.source), within.has(e.target)];
      // Lines on a way, and from a way to the bar that waits, are drawn with the group.
      if (from && (to || (e.target === b.join && e.way !== 'back'))) continue;
      if (from || (to && !left.has(e.target))) cross.push(e);
      else next.push(e);
    }
    edges = next;
    nodes.push(whole);
  }
  // Frames of stages that stand only inside a group are drawn there.
  const used = new Set(nodes.filter((n) => !n.frame).map((n) => n.stage));
  nodes = nodes.filter((n) => !n.frame || used.has(n.id));
  return solve({ ...m, nodes, edges }, narrow, cross, tight);
}

function drawGroup(m: Model, b: Block, narrow: boolean, shared?: string): Drawn {
  const ways = b.ways.map((way, i) => {
    const mine = new Set(way);
    // The head of a way stands first, so that the way starts there.
    const nodes = m.nodes.filter((n) => !n.frame && mine.has(n.id)).map((n) => (shared ? { ...n, stage: undefined } : n)).sort((x, y) => Number(y.id === b.heads[i]) - Number(x.id === b.heads[i]));
    const stages = new Set(nodes.map((n) => n.stage));
    const frames = m.nodes.filter((n) => n.frame && stages.has(n.id));
    const edges = m.edges.filter((e) => mine.has(e.source) && mine.has(e.target) && e.split !== b.key);
    const p = together({ ...m, nodes: [...nodes, ...frames], edges, blocks: m.blocks.filter((o) => mine.has(o.source)) }, narrow, !narrow);
    // What was drawn, not the room around it.
    const all = [...p.nodes, ...p.edges.flatMap((e) => [...(e.labelBox ? [e.labelBox] : []), ...e.points.map((q) => ({ ...q, width: 0 }))])];
    const left = Math.min(...all.map((n) => n.x));
    return { p, left, width: Math.max(...all.map((n) => n.x + n.width)) - left, height: Math.max(...p.nodes.map((n) => n.y + n.height)) };
  });
  const source = m.edges.find((e) => e.split === b.key)!;
  const rail = narrow ? 20 : 0;
  const between = narrow ? 0 : 32;
  const inside = narrow ? Math.max(...ways.map((w) => w.width)) + rail * 2 : ways.reduce((sum, w) => sum + w.width, 0) + between * (ways.length - 1);
  const width = Math.ceil(Math.max(inside, Math.min(measure(t.splitBar, '600 13px') + 32, 300)));
  const bar = (id: string, kind: 'split' | 'join' | 'and', ref: string, text: string, x: number, y: number, w: number): PlacedNode => {
    const titleRows = wrap(text, '600 13px', w - 24);
    const height = kind === 'and' ? 26 : Math.max(BAR, titleRows.length * 17 + 14);
    return { id, ref, bar: kind, kind: 'step', title: text, icon: 'check', subtitle: '', fact: '', role: -1, asks: false, titleRows, subRows: [], low: false, head: height, big: false, x, y, width: w, height };
  };
  const top = bar(`split:${b.key}`, 'split', source.ref, t.splitBar, 0, 0, width);
  const nodes: PlacedNode[] = [top];
  const edges: PlacedEdge[] = [];
  let x = (width - inside) / 2;
  let y = top.height + (narrow ? 24 : 32);
  const placed = ways.map((w, i) => {
    if (narrow && i) {
      const and = bar(`and:${b.key}:${i}`, 'and', source.ref, t.andBar, rail, y, width - rail * 2);
      nodes.push(and);
      y += and.height + 18;
    }
    const dx = (narrow ? (width - w.width) / 2 : x) - w.left;
    const dy = narrow ? y : top.height + 32;
    const move = <T extends Point>(q: T): T => ({ ...q, x: q.x + dx, y: q.y + dy });
    // Each way has its own copy of an end and of a stage's frame.
    const ids = new Map(w.p.nodes.map((n) => [n.id, n.bar ? n.id : n.big || n.end ? `${n.id}~w${b.key}.${i}` : n.id]));
    const name = (id: string) => ids.get(id) ?? id;
    const own = w.p.nodes.map((n) => move({ ...n, id: name(n.id), stage: n.stage && name(n.stage) }));
    nodes.push(...own);
    edges.push(...w.p.edges.map((e) => ({ ...e, id: e.id, source: name(e.source), target: name(e.target), points: e.points.map(move), labelBox: e.labelBox && move(e.labelBox) })));
    // The words of a way's last answer stand under it, above what comes next.
    const said = m.edges.some((e) => e.label && e.target === b.join && ids.has(e.source));
    if (narrow) y += w.height + (said ? 36 : 18);
    else x += w.width + between;
    return { own, ids };
  });
  const bottom = narrow ? y + 12 : top.height + 32 + Math.max(...ways.map((w) => w.height)) + 36;
  const join = b.join ? bar(`join:${b.key}`, 'join', m.nodes.find((n) => n.id === b.join)!.ref, t.joinBar, 0, bottom, width) : undefined;
  if (join) nodes.push(join);
  // From the bar into the first box of each way.
  placed.forEach(({ own, ids }, i) => {
    const e = m.edges.find((x) => x.split === b.key && x.target === b.heads[i])!;
    const head = own.find((n) => n.id === ids.get(b.heads[i]))!;
    // A way that starts in a stage is entered at its frame, above the frame's name.
    const to = own.find((n) => n.id === head.stage) ?? head;
    const level = to.y + Math.min(to.height / 2, 28);
    const points = narrow
      ? [{ x: rail / 2, y: top.height }, { x: rail / 2, y: level }, { x: to.x, y: level }]
      : [{ x: head.x + head.width / 2, y: top.height }, { x: head.x + head.width / 2, y: to.y }];
    edges.push({ ...e, source: top.id, target: to.id, points, labelBox: undefined });
  });
  // From each way down to the bar where they are waited for.
  if (join) {
    const loose: { e: Edge; from: PlacedNode }[] = [];
    placed.forEach(({ own, ids }) => {
      for (const e of m.edges) {
        const id = ids.get(e.source);
        if (!id || e.target !== b.join || e.way === 'back') continue;
        const from = own.find((n) => n.id === id)!;
        const cx = from.x + from.width / 2;
        const under = from.y + from.height;
        const frame = own.find((n) => n.id === from.stage);
        const size = e.label ? labelSize(e.label, 112) : undefined;
        if (narrow) {
          const side = width - rail / 2;
          const turn = under + 8;
          edges.push({ ...e, source: from.id, target: join.id, points: [{ x: cx, y: under }, { x: cx, y: turn }, { x: side, y: turn }, { x: side, y: join.y }], labelBox: size && { ...size, x: side - size.width - 4, y: turn + 2 } });
        } else if (!own.some((n) => n !== from && !n.big && cx > n.x - 4 && cx < n.x + n.width + 4 && n.y + n.height > under && n.y < join.y)) {
          const below = Math.max(under, frame ? frame.y + frame.height : under) + 4;
          // The words stand at the first height where no other line passes.
          let at = Math.min(below, join.y - (size?.height ?? 0) - 4);
          const crossed = (y: number) => edges.some((o) => o.points.some((q, k) => k && Math.min(q.x, o.points[k - 1].x) < cx + size!.width / 2 && Math.max(q.x, o.points[k - 1].x) > cx - size!.width / 2 && Math.min(q.y, o.points[k - 1].y) < y + size!.height + 3 && Math.max(q.y, o.points[k - 1].y) > y - 3));
          for (let y = at; size && y < join.y - size.height - 4; y += 6) if (!crossed(y)) { at = y; break; }
          edges.push({ ...e, source: from.id, target: join.id, points: [{ x: cx, y: under }, { x: cx, y: join.y }], labelBox: size && { ...size, x: cx - size.width / 2, y: at } });
        } else loose.push({ e, from });
      }
    });
    if (loose.length) {
      const solid = nodes.filter((n) => !n.big && n !== join);
      const wires = loose.map(({ e, from }) => ({ id: e.id, from, to: join, source: from.id, target: join.id, label: e.label ? labelSize(e.label, 112) : undefined }));
      const routed = route([...solid, join], nodes.filter((n) => n.big).map((n) => ({ x: n.x, y: n.y, width: n.width, height: n.head })), edges.map((e) => e.points), edges.flatMap((e) => (e.labelBox ? [e.labelBox] : [])), wires, { limit: Infinity, narrow });
      for (const { e, from } of loose) {
        const size = e.label ? labelSize(e.label, 112) : undefined;
        edges.push({ ...e, source: from.id, target: join.id, points: routed.paths.get(e.id)!, labelBox: size && { ...size, ...routed.places.get(e.id)! } });
      }
    }
  }
  return { nodes, edges, top, bottom: join, width, height: join ? join.y + join.height : Math.max(...nodes.map((n) => n.y + n.height)) };
}
