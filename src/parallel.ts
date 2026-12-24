// Ways that start together: where each group begins, what belongs to each way, and where the work waits for all.
import type { Item, Link } from './data.ts';

export type Block = {
  key: string;
  source: string;
  heads: string[];
  /** The box that waits for all of them. Without one, the ways never meet again. */
  join?: string;
  /** For each way, every box on it, up to the join. */
  ways: string[][];
};

export function blocks(items: Item[], links: Link[]): Block[] {
  const ahead = new Map<string, string[]>();
  for (const l of links) if (!l.loop) (ahead.get(l.from) ?? ahead.set(l.from, []).get(l.from)!).push(l.to);
  const reach = (from: string, stop?: string) => {
    const seen = new Set([from]);
    for (const id of seen) for (const to of ahead.get(id) ?? []) if (to !== stop) seen.add(to);
    return seen;
  };
  const waits = items.filter((i) => i.waitsForAll).map((i) => i.id);
  const keys = [...new Set(links.filter((l) => l.split).map((l) => l.split!))];
  return keys.flatMap((key) => {
    const mine = links.filter((l) => l.split === key);
    const heads = mine.map((l) => l.to);
    if (heads.length < 2) return [];
    const all = heads.map((h) => reach(h));
    // The first box they all arrive at that waits for them.
    const common = waits.filter((w) => all.every((set) => set.has(w)));
    const join = common.find((w) => !common.some((o) => o !== w && reach(o).has(w)));
    return [{ key, source: mine[0].from, heads, join, ways: heads.map((h) => (h === join ? [] : [...reach(h, join)])) }];
  });
}
