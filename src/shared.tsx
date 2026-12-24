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
export const data: Model = model(doc ?? { lang: 'vi', title: '', summary: '', roles: [], stages: [], items: [], links: [], tabs: [] });
export const parts = data.parts;

/** Set on the page's root when it is shown inside another page: no panning or zooming, so the outer page scrolls. */
export const embed = document.documentElement.dataset.embed !== undefined;

/** The three built-in views, then `t1` to `t4` for the tabs the data brings. */
export type View = string;
const has = {
  flow: true,
  people: data.people.length > 0,
  rules: data.rules.deciders.length + data.rules.checks.length + data.rules.limits.length + data.rules.loops.length > 0,
};
export const views: View[] = [...(['flow', 'people', 'rules'] as const).filter((v) => has[v]), ...data.tabs.map((tab) => tab.id)];
export const tabOf = (view: View) => data.tabs.find((tab) => tab.id === view);

/** The view where a part has its own box. */
const home = (id: string): View => parts[id].tab ?? (parts[id].kind === 'role' ? (has.people ? 'people' : 'flow') : 'flow');
export const address = (view: View, id?: string, mark?: boolean) => (id ? `#${view}/${id}${mark ? '/mark' : ''}` : `#${view}`);
/** `mark`: the flow with the boxes of `id` marked, and no detail over it. */
export function read(hash: string): { view: View; id?: string; mark: boolean } {
  const [first, id, more] = hash.replace(/^#/, '').split('/');
  const view = views.find((v) => v === first) ?? 'flow';
  const known = id && parts[id] ? id : undefined;
  return { view, id: known, mark: view === 'flow' && !!known && more === 'mark' && !!parts[known].uses?.length };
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
  // From the flow, a thing of a tab opens beside it, so that the boxes that use it can be seen.
  const here = view === 'flow' ? (parts[id].kind === 'entry' ? 'flow' : home(id)) : parts[id].kind === 'stage' ? 'flow' : view;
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
  box: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  tool: <path d="M14.5 6.5a4 4 0 004.9 4.9l-8.7 8.7a2.3 2.3 0 01-3.3-3.3l8.7-8.7a4 4 0 00-1.600-1.600zM14.500 6.500a4 4 0 015-2.200l-2.700 2.700.500 2.200 2.200.500 2.700-2.700" />,
  book: <path d="M4 5c3-1 6-.500 8 1.500 2-2 5-2.500 8-1.500v13c-3-1-6-.500-8 1.500-2-2-5-2.500-8-1.500zM12 6.500v13" />,
  bolt: <path d="M13 3L5 13.500h5L9 21l8-10.500h-5z" />,
  bot: <path d="M6 8h12a2 2 0 012 2v7a2 2 0 01-2 2H6a2 2 0 01-2-2v-7a2 2 0 012-2zM12 8V4M9 13v1M15 13v1" />,
  place: <path d="M12 21s-6.500-5.800-6.500-11a6.500 6.500 0 0113 0c0 5.200-6.500 11-6.500 11zM12 12.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z" />,
  shield: <path d="M12 3l8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6z" />,
  money: <path d="M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v.100M18 15v.100" />,
  warning: <path d="M12 4l9 16H3zM12 10v4M12 17v.100" />,
  folder: <path d="M3 6h6l2 2.500h10V19H3z" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.100M4 12h.100M4 18h.100" />,
  truck: <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z" />,
  service: <path d="M4 4h16v7H4zM4 13h16v7H4zM7.500 7.500v.100M7.500 16.500v.100M11 7.500h6M11 16.500h6" />,
  file: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />,
  search: <path d="M10.500 18a7.500 7.500 0 100-15 7.500 7.500 0 000 15zM16 16l5 5" />,
};
const OF_KIND: Record<PartKind, string> = { start: 'queue', step: 'work', decision: 'check', end: 'end', stage: 'work', role: 'person', entry: 'list' };
export const ROLE_ICON = { person: 'person', service: 'service', agent: 'bot' } as const;
export const tabIcon = (name?: string) => (name && ICONS[name] ? name : 'list');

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
      <Icon name={p.kind === 'entry' ? tabIcon(p.icon) : p.role ? ROLE_ICON[p.role] : OF_KIND[p.kind]} />
      <span>{p.name}</span>
    </a>
  );
}
