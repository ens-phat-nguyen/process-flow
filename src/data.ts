// The data of one process, as the AI writes it. The tool in the skill checks it. The page only reads it,
// and drops what it cannot show, so that no internal code ever reaches the screen.
export type RoleKind = 'person' | 'service' | 'agent';
export type Role = { id: string; name: string; about: string; kind: RoleKind };
/** A file whose text the tool copied into the page. */
export type TextFile = { name: string; from: string; copied: string; partial: boolean; text: string };
export type Kind = 'start' | 'step' | 'decision' | 'end';
export type Item = {
  id: string;
  kind: Kind;
  name: string;
  /** Who does it, or who decides: often one person, sometimes several together. */
  by: string[];
  stage: string;
  description: string;
  inputs: string[];
  outputs: string[];
  tools: string[];
  rules: string[];
  timeLimit: string;
  /** The process stands still until this person does something. */
  needsPerson: boolean;
  /** Who may be asked, and when. */
  mayAsk: string;
  /** The work waits here until every way that started together has arrived. */
  waitsForAll: boolean;
  files: TextFile[];
};
export type Link = { from: string; to: string; label: string; when: string; loop: boolean; limit?: number;
  /** Links with the same `split` all start together. Without it, one way or another is taken. */
  split?: string };
export type Stage = { name: string; about: string; lead?: string };
/** A thing of one kind on an extra tab: an agent, a station, a supplier. */
export type Entry = { id: string; name: string; description: string; facts: { label: string; text: string }[]; links: string[]; files: TextFile[] };
/** `grid`: what the columns are when the tab is a grid: `roles`, `steps`, `stages` or the id of another tab. */
export type Tab = { id: string; name: string; question: string; icon: string; grid: string; entries: Entry[] };
export type Doc = { lang: 'vi' | 'en'; title: string; summary: string; roles: Role[]; stages: Stage[]; items: Item[]; links: Link[]; tabs: Tab[] };

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).normalize('NFC').trim() : '');
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(str) : [str(v)]).filter(Boolean);

const files = (v: unknown): TextFile[] => list(v).filter((f) => typeof f.text === 'string' && str(f.name)).map((f) => ({ name: str(f.name), from: str(f.from), copied: str(f.copied), partial: f.partial === true, text: f.text as string }));

export function normalise(input: unknown): Doc | undefined {
  if (!isObj(input)) return undefined;
  const roles = list(input.roles).map((r) => ({ id: str(r.id), name: str(r.name), about: str(r.about), kind: (r.kind === 'service' || r.kind === 'agent' ? r.kind : 'person') as RoleKind })).filter((r) => r.id && r.name);
  const role = (v: unknown) => (roles.some((r) => r.id === str(v)) ? str(v) : undefined);
  const items: Item[] = [];
  const links: Link[] = [];
  let splits = 0;
  const link = (from: string, c: Raw) => {
    const limit = Math.floor(Number(c.limit));
    const to = Array.isArray(c.to) ? [...new Set(c.to.map(str).filter(Boolean))] : [str(c.to)];
    const split = to.length > 1 ? { split: `s${++splits}` } : {};
    for (const x of to) links.push({ from, to: x, label: str(c.label), when: str(c.when), loop: c.loop === true, ...(limit > 0 ? { limit } : {}), ...split });
  };
  for (const [key, kind] of [['starts', 'start'], ['steps', 'step'], ['decisions', 'decision'], ['ends', 'end']] as const) {
    for (const x of list(input[key])) {
      const id = str(x.id);
      const name = str(x.name);
      if (!id || !name || items.some((i) => i.id === id)) continue;
      items.push({
        id,
        kind,
        name,
        by: [...new Set(texts(kind === 'decision' ? x.decider : x.role).filter((v) => role(v)))],
        stage: kind === 'step' || kind === 'decision' ? str(x.stage) : '',
        description: str(x.description),
        inputs: texts(x.inputs),
        outputs: texts(x.outputs),
        tools: texts(x.tools),
        rules: texts(x.rules),
        timeLimit: str(x.timeLimit),
        needsPerson: x.needsPerson === true,
        mayAsk: str(x.mayAsk),
        waitsForAll: kind !== 'start' && x.waitsForAll === true,
        files: kind === 'step' || kind === 'decision' ? files(x.files) : [],
      });
      if (kind === 'decision') for (const o of list(x.outcomes)) link(id, o);
    }
  }
  for (const c of list(input.connections)) link(str(c.from), c);
  const known = new Set(items.map((i) => i.id));
  const taken = new Set<string>();
  const tabs = list(input.tabs)
    .map((tab) => ({
      id: str(tab.id),
      grid: str(tab.grid),
      name: str(tab.name),
      question: str(tab.question),
      icon: str(tab.icon),
      entries: list(tab.items)
        .map((x) => ({
          id: str(x.id),
          name: str(x.name),
          description: str(x.description),
          facts: list(x.facts).map((f) => ({ label: str(f.label), text: str(f.text) })).filter((f) => f.label && f.text),
          links: texts(x.links),
          files: files(x.files),
        }))
        .filter((x) => x.id && x.name && !taken.has(x.id) && !!taken.add(x.id)),
    }))
    .filter((tab) => tab.name && tab.entries.length)
    .slice(0, 4);
  return {
    tabs,
    lang: input.lang === 'en' ? 'en' : 'vi',
    title: str(input.title),
    summary: str(input.summary),
    roles,
    stages: list(input.stages).map((s) => ({ name: str(s.name), about: str(s.about), lead: role(s.lead) })),
    items,
    links: links.filter((l) => known.has(l.from) && known.has(l.to) && l.from !== l.to),
  };
}
