// The data of one process, as the AI writes it. The tool in the skill checks it. The page only reads it,
// and drops what it cannot show, so that no internal code ever reaches the screen.
export type Role = { id: string; name: string; about: string };
export type Kind = 'start' | 'step' | 'decision' | 'end';
export type Item = {
  id: string;
  kind: Kind;
  name: string;
  role?: string;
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
};
export type Link = { from: string; to: string; label: string; when: string; loop: boolean; limit?: number };
export type Stage = { name: string; about: string; lead?: string };
export type Doc = { lang: 'vi' | 'en'; title: string; summary: string; roles: Role[]; stages: Stage[]; items: Item[]; links: Link[] };

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).normalize('NFC').trim() : '');
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(str) : [str(v)]).filter(Boolean);

export function normalise(input: unknown): Doc | undefined {
  if (!isObj(input)) return undefined;
  const roles = list(input.roles).map((r) => ({ id: str(r.id), name: str(r.name), about: str(r.about) })).filter((r) => r.id && r.name);
  const role = (v: unknown) => (roles.some((r) => r.id === str(v)) ? str(v) : undefined);
  const items: Item[] = [];
  const links: Link[] = [];
  const link = (from: string, c: Raw) => {
    const limit = Math.floor(Number(c.limit));
    links.push({ from, to: str(c.to), label: str(c.label), when: str(c.when), loop: c.loop === true, ...(limit > 0 ? { limit } : {}) });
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
        role: role(kind === 'decision' ? x.decider : x.role),
        stage: kind === 'step' || kind === 'decision' ? str(x.stage) : '',
        description: str(x.description),
        inputs: texts(x.inputs),
        outputs: texts(x.outputs),
        tools: texts(x.tools),
        rules: texts(x.rules),
        timeLimit: str(x.timeLimit),
        needsPerson: x.needsPerson === true,
        mayAsk: str(x.mayAsk),
      });
      if (kind === 'decision') for (const o of list(x.outcomes)) link(id, o);
    }
  }
  for (const c of list(input.connections)) link(str(c.from), c);
  const known = new Set(items.map((i) => i.id));
  return {
    lang: input.lang === 'en' ? 'en' : 'vi',
    title: str(input.title),
    summary: str(input.summary),
    roles,
    stages: list(input.stages).map((s) => ({ name: str(s.name), about: str(s.about), lead: role(s.lead) })),
    items,
    links: links.filter((l) => known.has(l.from) && known.has(l.to) && l.from !== l.to),
  };
}
