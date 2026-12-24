// Upright and level lines around boxes. A search on the grid of all useful positions: a line pays for its
// length, its corners and each line it crosses, may not run through a box, and shares its way only with
// lines that go to the same box.
type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };
type Size = { width: number; height: number };
export type Wire = { id: string; source: string; target: string; from: Box; to: Box; label?: Size };
export type Port = { side: 'top' | 'bottom' | 'left' | 'right'; at: Point; stub: Point; cost: number };

const STUB = 12;
const CLEAR = 7;

function ports(b: Box, narrow: boolean): Port[] {
  const out: Port[] = [];
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const across = b.width > 260 ? (narrow ? [0, -92, 92, -130, 130] : [0, -48, 48, -96, 96]) : [0, -36, 36];
  for (const dx of across)
    for (const [side, y, dy] of [['top', b.y, -STUB], ['bottom', b.y + b.height, STUB]] as const)
      out.push({ side, at: { x: cx + dx, y }, stub: { x: cx + dx, y: y + dy }, cost: dx ? 4 : 0 });
  for (const dy of [0, -16, 16])
    for (const [side, x, dx] of [['left', b.x, -STUB], ['right', b.x + b.width, STUB]] as const)
      out.push({ side, at: { x, y: cy + dy }, stub: { x: x + dx, y: cy + dy }, cost: dy ? 4 : 0 });
  return out;
}

function sorted(values: number[]) {
  const out: number[] = [];
  for (const v of values.map((v) => Math.round(v * 2) / 2).sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] >= 1) out.push(v);
  return out;
}
/** Extra lanes in wide gaps, so that lines beside each other keep an even distance. */
function lanes(values: number[]) {
  const out = [...values];
  values.slice(1).forEach((v, i) => {
    const a = values[i];
    const n = Math.min(6, Math.floor((v - a) / 14) - 1);
    for (let k = 1; k <= n; k++) out.push(a + ((v - a) * k) / (n + 1));
  });
  return sorted(out);
}
const nearest = (list: number[], v: number) => {
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo && v - list[lo - 1] < list[lo] - v ? lo - 1 : lo;
};

class Queue {
  private keys: number[] = [];
  private items: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(key: number, item: number) {
    let i = this.keys.length;
    while (i) {
      const up = (i - 1) >> 1;
      if (this.keys[up] <= key) break;
      this.keys[i] = this.keys[up];
      this.items[i] = this.items[up];
      i = up;
    }
    this.keys[i] = key;
    this.items[i] = item;
  }
  pop() {
    const top = this.items[0];
    const key = this.keys.pop()!;
    const item = this.items.pop()!;
    const n = this.keys.length;
    let i = 0;
    while (2 * i + 1 < n) {
      let c = 2 * i + 1;
      if (c + 1 < n && this.keys[c + 1] < this.keys[c]) c++;
      if (this.keys[c] >= key) break;
      this.keys[i] = this.keys[c];
      this.items[i] = this.items[c];
      i = c;
    }
    if (n) ((this.keys[i] = key), (this.items[i] = item));
    return top;
  }
}

export function route(boxes: Box[], solid: Box[], fixed: Point[][], written: Box[], wires: Wire[], options: { limit: number; narrow: boolean }) {
  const { limit, narrow } = options;
  const all = wires.flatMap((w) => [w.from, w.to]);
  const minX = Math.max(-limit, Math.min(0, ...boxes.map((b) => b.x)) - 70);
  const maxX = Math.min(limit, Math.max(0, ...boxes.map((b) => b.x + b.width)) + 70);
  const xs = lanes(
    sorted([
      0,
      minX,
      maxX,
      ...boxes.flatMap((b) => [b.x - STUB, b.x + b.width + STUB]),
      ...solid.flatMap((b) => [b.x - 6, b.x + b.width + 6]),
      ...all.flatMap((b) => ports(b, narrow).map((p) => p.stub.x)),
    ]),
  );
  const ys = lanes(sorted([...boxes.flatMap((b) => [b.y - STUB, b.y + b.height + STUB]), ...solid.flatMap((b) => [b.y - 6, b.y + b.height + 8]), ...all.flatMap((b) => ports(b, narrow).map((p) => p.stub.y))]));
  const W = xs.length;
  const H = ys.length;
  const N = W * H;

  const within = (x: number, y: number) => boxes.some((b) => x > b.x - CLEAR && x < b.x + b.width + CLEAR && y > b.y - CLEAR && y < b.y + b.height + CLEAR) || solid.some((b) => x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height);
  // Which way out of each point is open: right, and down.
  const openRight = new Uint8Array(N);
  const openDown = new Uint8Array(N);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      if (i + 1 < W && !within((xs[i] + xs[i + 1]) / 2, ys[j]) && !within(xs[i], ys[j]) && !within(xs[i + 1], ys[j])) openRight[j * W + i] = 1;
      if (j + 1 < H && !within(xs[i], (ys[j] + ys[j + 1]) / 2) && !within(xs[i], ys[j]) && !within(xs[i], ys[j + 1])) openDown[j * W + i] = 1;
    }

  // What already runs where: the boxes the lines go to.
  const level: (string[] | undefined)[] = new Array(N);
  const upright: (string[] | undefined)[] = new Array(N);
  const atLevel: (string[] | undefined)[] = new Array(N);
  const atUpright: (string[] | undefined)[] = new Array(N);
  const mark = (list: (string[] | undefined)[], i: number, who: string) => (list[i] ??= []).push(who);
  const lay = (points: Point[], who: string) => {
    for (let k = 1; k < points.length; k++) {
      const [a, b] = [points[k - 1], points[k]];
      if (Math.abs(a.y - b.y) < 0.6) {
        const j = nearest(ys, a.y);
        if (Math.abs(ys[j] - a.y) > 6) continue;
        const [from, to] = [nearest(xs, Math.min(a.x, b.x)), nearest(xs, Math.max(a.x, b.x))];
        for (let i = from; i <= to; i++) {
          if (i < to) mark(level, j * W + i, who);
          if (i > from && i < to) mark(atLevel, j * W + i, who);
        }
      } else {
        const i = nearest(xs, a.x);
        if (Math.abs(xs[i] - a.x) > 6) continue;
        const inRange = (y: number) => y > Math.min(a.y, b.y) - 0.6 && y < Math.max(a.y, b.y) + 0.6;
        for (let j = 0; j < H; j++) {
          if (!inRange(ys[j])) continue;
          if (j + 1 < H && inRange(ys[j + 1])) mark(upright, j * W + i, who);
          if (ys[j] > Math.min(a.y, b.y) + 0.6 && ys[j] < Math.max(a.y, b.y) - 0.6) mark(atUpright, j * W + i, who);
        }
      }
    }
  };
  for (const f of fixed) lay(f, '');

  const paths = new Map<string, Point[]>();
  const used = new Map<string, { out: boolean; wire: Wire }[]>();
  const key = (b: Box, p: Port) => `${b.x},${b.y},${p.at.x},${p.at.y}`;
  let cost = 0;
  const other = (list: string[] | undefined, mine: string) => !!list && list.some((w) => w !== mine);
  const same = (list: string[] | undefined, mine: string) => !!list && list.includes(mine);

  // Short lines first: long ones can go around them.
  const span = (w: Wire) => Math.abs(w.from.x + w.from.width / 2 - w.to.x - w.to.width / 2) + Math.abs(w.from.y - w.to.y);
  for (const w of [...wires].sort((a, b) => span(a) - span(b))) {
    const starts = ports(w.from, narrow);
    const ends = new Map<number, { port: Port; extra: number }[]>();
    for (const port of ports(w.to, narrow)) {
      const [i, j] = [nearest(xs, port.stub.x), nearest(ys, port.stub.y)];
      if (within(xs[i], ys[j])) continue;
      const here = used.get(key(w.to, port)) ?? [];
      // Lines into the same box may share their end; a way in and a way out may not.
      const extra = port.cost + (here.some((u) => u.out) ? 600 : 0) + (port.side === 'top' && !port.cost && fixed.some((f) => Math.abs(f[f.length - 1].x - port.at.x) < 1 && Math.abs(f[f.length - 1].y - port.at.y) < 80) ? 50 : 0);
      const list = ends.get(j * W + i) ?? [];
      list.push({ port, extra });
      ends.set(j * W + i, list);
    }
    const goal = { x: w.to.x + w.to.width / 2, y: w.to.y + w.to.height / 2 };
    const dist = new Float64Array(N * 4).fill(Infinity);
    const back = new Int32Array(N * 4).fill(-1);
    const origin = new Map<number, Port>();
    const queue = new Queue();
    const h = (v: number) => Math.max(0, Math.abs(xs[v % W] - goal.x) - w.to.width / 2 - STUB) + Math.max(0, Math.abs(ys[(v / W) | 0] - goal.y) - w.to.height / 2 - STUB);
    const DIR = { right: 0, bottom: 1, left: 2, top: 3 } as const;
    for (const port of starts) {
      const [i, j] = [nearest(xs, port.stub.x), nearest(ys, port.stub.y)];
      if (within(xs[i], ys[j])) continue;
      const here = used.get(key(w.from, port)) ?? [];
      const at = j * W + i;
      const state = at * 4 + DIR[port.side];
      // Two ways out of one box part at once, so that each has its own words.
      const c = port.cost + STUB + (here.some((u) => !u.out) ? 600 : 0) + (here.some((u) => u.out) ? 90 : 0) + (port.side === 'top' ? 16 : 0) + (fixed.some((f) => Math.abs(f[0].x - port.at.x) < 1 && Math.abs(f[0].y - port.at.y) < 1) ? 300 : 0);
      if (c < dist[state]) ((dist[state] = c), origin.set(state, port), queue.push(c + h(at), state));
    }
    let found: { state: number; port: Port; total: number } | undefined;
    while (queue.size) {
      const state = queue.pop();
      const v = (state / 4) | 0;
      const dir = state % 4;
      const d = dist[state];
      if (found && d + h(v) >= found.total) break;
      for (const { port, extra } of ends.get(v) ?? []) {
        // The arrow points into the box.
        const want = (DIR[port.side] + 2) % 4;
        const total = d + extra + STUB + (dir === want ? 0 : (dir + 2) % 4 === want ? 400 : 36);
        if (!found || total < found.total) found = { state, port, total };
      }
      const i = v % W;
      const j = (v / W) | 0;
      for (let next = 0; next < 4; next++) {
        if (next === (dir + 2) % 4) continue;
        const flat = next % 2 === 0;
        let to: number;
        let seg: number;
        if (next === 0) ((to = v + 1), (seg = v), (i + 1 < W && openRight[v]) || (to = -1));
        else if (next === 2) ((to = v - 1), (seg = v - 1), (i > 0 && openRight[v - 1]) || (to = -1));
        else if (next === 1) ((to = v + W), (seg = v), (j + 1 < H && openDown[v]) || (to = -1));
        else ((to = v - W), (seg = v - W), (j > 0 && openDown[v - W]) || (to = -1));
        if (to < 0) continue;
        const length = flat ? Math.abs(xs[to % W] - xs[i]) : Math.abs(ys[(to / W) | 0] - ys[j]);
        const runs = flat ? level : upright;
        const shared = same(runs[seg], w.target) && !other(runs[seg], w.target);
        let c = length * (shared ? 0.35 : 1) + (next === dir ? 0 : 36);
        // Over another line, or along it.
        if (other(runs[seg], w.target)) c += 120 + length * 8;
        if (next === dir && other(flat ? atUpright[v] : atLevel[v], w.target)) c += 220;
        // Close beside another line.
        const step = flat ? W : 1;
        for (const k of [-1, 1]) {
          const beside = flat ? j + k : i + k;
          if (beside < 0 || beside >= (flat ? H : W)) continue;
          if (Math.abs(flat ? ys[beside] - ys[j] : xs[beside] - xs[i]) < 11 && other(runs[seg + k * step], w.target)) c += length * 1.5;
        }
        const s = to * 4 + next;
        if (d + c < dist[s]) {
          dist[s] = d + c;
          back[s] = state;
          origin.set(s, origin.get(state)!);
          queue.push(d + c + h(to), s);
        }
      }
    }
    if (!found) {
      // No way around: straight, and a high price, so that another placing is chosen.
      const a = { x: w.from.x + w.from.width / 2, y: w.from.y + w.from.height };
      const b = { x: w.to.x + w.to.width / 2, y: w.to.y };
      paths.set(w.id, [a, { x: a.x, y: b.y - STUB }, { x: b.x, y: b.y - STUB }, b]);
      cost += 100000;
      continue;
    }
    const first = origin.get(found.state)!;
    const way: Point[] = [];
    for (let s = found.state; s >= 0; s = back[s]) way.push({ x: xs[((s / 4) | 0) % W], y: ys[(((s / 4) | 0) / W) | 0] });
    way.reverse();
    const points = straighten(tidy([first.at, first.stub, ...way, found.port.stub, found.port.at]), w.from, w.to, [...boxes, ...solid]);
    paths.set(w.id, points);
    lay(points, w.target);
    (used.get(key(w.from, first)) ?? used.set(key(w.from, first), []).get(key(w.from, first))!).push({ out: true, wire: w });
    (used.get(key(w.to, found.port)) ?? used.set(key(w.to, found.port), []).get(key(w.to, found.port))!).push({ out: false, wire: w });
    cost += found.total;
  }

  const { places, penalty } = words(boxes, [...solid, ...written], fixed, wires, paths, limit);
  return { paths, places, cost: cost + penalty };
}

/** Removes points that add nothing, and makes pieces that are all but upright or level exactly so. */
function tidy(points: Point[]) {
  const p = points.map((q) => ({ ...q }));
  // The grid rounds to half a pixel; the ends of a line are exact.
  for (let i = 1; i < p.length - 1; i++) {
    if (Math.abs(p[i].x - p[i - 1].x) < 1.5) p[i].x = p[i - 1].x;
    if (Math.abs(p[i].y - p[i - 1].y) < 1.5) p[i].y = p[i - 1].y;
  }
  const n = p.length - 1;
  if (Math.abs(p[n - 1].x - p[n].x) < 1.5) p[n - 1].x = p[n].x;
  if (Math.abs(p[n - 1].y - p[n].y) < 1.5) p[n - 1].y = p[n].y;
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [a, b, c] = [out[out.length - 1], p[i], p[i + 1]];
    if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && c) continue;
    if (c && ((Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5) || (Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5))) continue;
    out.push(b);
  }
  return out;
}

/** Takes out a small step in a line by moving the end that may move along the side of its box. */
function straighten(points: Point[], from: Box, to: Box, boxes: Box[]) {
  let p = points;
  for (let k = 1; k + 2 < p.length; k++) {
    for (const axis of ['x', 'y'] as const) {
      const size = axis === 'x' ? 'width' : 'height';
      const step = Math.abs(p[k + 1][axis] - p[k][axis]);
      if (step < 0.5 || step > 24 || Math.abs(p[k - 1][axis] - p[k][axis]) > 0.5 || Math.abs(p[k + 2][axis] - p[k + 1][axis]) > 0.5) continue;
      const atEnd = k + 2 === p.length - 1;
      if (!atEnd && k !== 1) continue;
      const [box, value] = atEnd ? [to, p[k][axis]] : [from, p[k + 1][axis]];
      if (value < box[axis] + 8 || value > box[axis] + box[size] - 8) continue;
      const moved = p.map((q, i) => ((atEnd ? i > k : i <= k) ? { ...q, [axis]: value } : q));
      const clear = moved.slice(1).every((b, i) => {
        const a = moved[i];
        return !boxes.some((o) => Math.max(a.x, b.x) > o.x + 1 && Math.min(a.x, b.x) < o.x + o.width - 1 && Math.max(a.y, b.y) > o.y + 1 && Math.min(a.y, b.y) < o.y + o.height - 1);
      });
      if (clear) return straighten(tidy(moved), from, to, boxes);
    }
  }
  return p;
}

/** Where the words of each line go: on their own line, near where it starts, over nothing else. */
function words(boxes: Box[], solid: Box[], fixed: Point[][], wires: Wire[], paths: Map<string, Point[]>, limit: number) {
  const places = new Map<string, Box>();
  const hit = (a: Box, b: Box, m = 0) => a.x < b.x + b.width + m && b.x < a.x + a.width + m && a.y < b.y + b.height + m && b.y < a.y + a.height + m;
  const pieces = (points: Point[]) => points.slice(1).map((b, i) => ({ x: Math.min(points[i].x, b.x), y: Math.min(points[i].y, b.y), width: Math.abs(points[i].x - b.x), height: Math.abs(points[i].y - b.y) }));
  const lines = [...fixed.map((f) => ({ id: '', pieces: pieces(f) })), ...[...paths].map(([id, p]) => ({ id, pieces: pieces(p) }))];
  let penalty = 0;
  for (const w of wires) {
    if (!w.label) continue;
    const points = paths.get(w.id)!;
    let best: Box | undefined;
    let least = Infinity;
    let gone = 0;
    for (let k = 1; k < points.length; k++) {
      const [a, b] = [points[k - 1], points[k]];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const flat = Math.abs(a.y - b.y) < 0.5;
      for (let at = 0; at <= length; at += 6) {
        const x = a.x + ((b.x - a.x) * at) / (length || 1);
        const y = a.y + ((b.y - a.y) * at) / (length || 1);
        const along = flat ? w.label.width : w.label.height;
        const fits = at >= along / 2 + 3 && length - at >= along / 2 + 3;
        for (const off of fits ? [0, -1, 1] : [-1, 1]) {
          const box = {
            x: x - w.label.width / 2 + (!flat ? off * (w.label.width / 2 + 3) : 0),
            y: y - w.label.height / 2 + (flat ? off * (w.label.height / 2 + 2) : 0),
            width: w.label.width,
            height: w.label.height,
          };
          let c = (gone + at) * 0.4 + (off ? 70 : 0);
          if (boxes.some((o) => hit(box, o, 2)) || solid.some((o) => hit(box, o))) c += 4000;
          if ([...places.values()].some((o) => hit(box, o, 2))) c += 3000;
          for (const l of lines) if (l.id !== w.id && l.pieces.some((piece) => hit(box, piece, 1))) c += 500;
          if (box.x < -limit || box.x + box.width > limit) c += 2000;
          if (c < least) ((least = c), (best = box));
        }
      }
      gone += length;
    }
    places.set(w.id, best!);
    penalty += Math.min(least, 4000);
  }
  return { places, penalty };
}
