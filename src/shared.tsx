// The data of the page, addresses, icons and small pieces that every view uses.
import type { ReactNode } from 'react';
import { normalise, type Doc } from './data.ts';
import { model, type Model, type PartKind } from './model.ts';
import { setLang } from './text.ts';

function load(): Doc | undefined {
  try {
    return normalise(JSON.parse(document.getElementById('data')!.textContent!));
  } catch {
    return undefined;
  }
}
export const doc = load();
setLang(doc?.lang ?? 'vi');
export const data: Model = model(doc ?? { lang: 'vi', title: '', summary: '', roles: [], stages: [], items: [], links: [] });
export const parts = data.parts;

/** Set on the page's root when it is shown inside another page: no panning or zooming, so the outer page scrolls. */
export const embed = document.documentElement.dataset.embed !== undefined;

export type View = 'flow' | 'people' | 'rules';
const has = {
  flow: true,
  people: data.people.length > 0,
  rules: data.rules.deciders.length + data.rules.checks.length + data.rules.limits.length + data.rules.loops.length > 0,
};
export const views = (['flow', 'people', 'rules'] as const).filter((v) => has[v]);

/** The view where a part has its own box. */
const home = (id: string): View => (parts[id].kind === 'role' ? (has.people ? 'people' : 'flow') : 'flow');
export const address = (view: View, id?: string) => (id ? `#${view}/${id}` : `#${view}`);
export function read(hash: string): { view: View; id?: string } {
  const [first, id] = hash.replace(/^#/, '').split('/');
  const view = views.find((v) => v === first) ?? 'flow';
  return { view, id: id && parts[id] ? id : undefined };
}

export function go(hash: string) {
  if (hash === location.hash) return;
  // Some sandboxes refuse history calls; the address alone still works there.
  try {
    // Inside another page, adding to the history would take over that page's Back button.
    if (embed) history.replaceState(null, '', hash);
    else history.pushState({ n: (history.state?.n ?? 0) + 1 }, '', hash);
    dispatchEvent(new PopStateEvent('popstate'));
  } catch {
    location.hash = hash;
  }
}

/** Opens a part: in this view when it is here, otherwise in the view that is about it. */
export function open(id: string) {
  const { view } = read(location.hash);
  const here = view !== 'flow' && parts[id].kind !== 'stage' ? view : home(id);
  go(address(here, id));
}

const ACCENTS = ['#2563eb', '#7c3aed', '#be185d', '#0f766e', '#b91c1c', '#4d7c0f', '#0e7490', '#475569'];
export const accent = (role: number) => (role < 0 ? '#565d66' : ACCENTS[role % ACCENTS.length]);

const ICONS: Record<string, ReactNode> = {
  queue: <path d="M3 12h5l1.5 3h5L16 12h5M5 5h14l2 7v7H3v-7z" />,
  work: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  check: <path d="M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5" />,
  end: <path d="M12 21a9 9 0 100-18 9 9 0 000 18zM8 12l3 3 5-6" />,
  person: <path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20c.8-3.8 3.8-5.5 7.5-5.5s6.700 1.7 7.5 5.5" />,
  search: <path d="M10.500 18a7.500 7.500 0 100-15 7.500 7.500 0 000 15zM16 16l5 5" />,
};
const OF_KIND: Record<PartKind, string> = { start: 'queue', step: 'work', decision: 'check', end: 'end', stage: 'work', role: 'person' };

export const Icon = ({ name, color, label }: { name: string; color?: string; label?: string }) => (
  <svg className="icon" viewBox="0 0 24 24" style={{ color }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    {ICONS[name]}
  </svg>
);

/** A link to a part, as a chip. */
export function Chip({ id }: { id: string }) {
  const p = parts[id];
  return (
    <a
      className={p.kind === 'decision' && p.status ? 'chip human' : 'chip'}
      href={address(home(id), id)}
      data-ref={id}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        open(id);
      }}
    >
      <Icon name={OF_KIND[p.kind]} />
      <span>{p.name}</span>
    </a>
  );
}
