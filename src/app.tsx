// The page: navigation and search on top, one view below, and the detail of a part beside it.
// People only view; all text is escaped by React.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, PersonMark } from './canvas.tsx';
import { layout, type Placed } from './layout.ts';
import type { Group, Part } from './model.ts';
import { address, Chip, data, doc, embed, go, Icon, open, parts, read, views, type View } from './shared.tsx';
import { t } from './text.ts';
import './viewer.css';
import './style.css';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Finds a part by its name, in all views. */
function Search() {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const found = useMemo(() => {
    const q = plain(text.trim());
    if (!q) return [];
    const starts = (name: string) => (plain(name).startsWith(q) ? 0 : 1);
    return Object.values(parts)
      .filter((p) => plain(p.name).includes(q))
      .sort((a, b) => starts(a.name) - starts(b.name) || a.name.localeCompare(b.name))
      .slice(0, 20);
  }, [text]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      input.current!.focus();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const choose = (id: string) => {
    setText('');
    input.current!.blur();
    open(id);
  };
  return (
    <div className="search">
      <Icon name="search" />
      <input
        ref={input}
        type="search"
        placeholder={t.find}
        aria-label={t.findLabel}
        role="combobox"
        aria-expanded={found.length > 0}
        aria-controls="found"
        aria-activedescendant={found[at] ? `found-${at}` : undefined}
        value={text}
        onChange={(e) => (setText(e.target.value), setAt(0))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((found.length + at + (e.key === 'ArrowDown' ? 1 : -1)) % (found.length || 1));
          } else if (e.key === 'Enter' && found[at]) choose(found[at].id);
          else if (e.key === 'Escape') {
            e.stopPropagation();
            setText('');
            input.current!.blur();
          }
        }}
      />
      {text.trim() && (
        <ul id="found" role="listbox">
          {found.map((p, i) => (
            <li key={p.id} id={`found-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(p.id)}>
              <span>{p.name}</span>
              <small>{p.kindText}</small>
            </li>
          ))}
          {found.length === 0 && <li className="none">{t.notFound}</li>}
        </ul>
      )}
    </div>
  );
}

/** Only what this diagram uses. */
function Legend() {
  const used = {
    must: data.nodes.some((n) => n.person),
    ask: data.nodes.some((n) => n.asks),
    main: data.edges.some((e) => e.way === 'main'),
    other: data.edges.some((e) => e.way !== 'main'),
    limit: data.rules.loops.length > 0,
  };
  const key = (cls: string) => (
    <svg viewBox="0 0 24 8" className={cls}>
      <path d="M0 4h24" />
    </svg>
  );
  return (
    <ul className="legend" aria-label={t.legend}>
      {used.must && (
        <li>
          <PersonMark person="approve" /> {t.legendMust}
        </li>
      )}
      {used.ask && (
        <li>
          <PersonMark person="ask" /> {t.legendAsk}
        </li>
      )}
      {used.main && (
        <li>
          {key('key main')} {t.legendMain}
        </li>
      )}
      {used.other && (
        <li>
          {key('key')} {t.legendOther}
        </li>
      )}
      {used.limit && (
        <li>
          <span className="fact">{t.atMost(2).replace('2', 'n')}</span> {t.legendLimit}
        </li>
      )}
    </ul>
  );
}

function Side({ side, groups }: { side: 'in' | 'out'; groups: Group[] }) {
  return (
    <div className={`side ${side}`}>
      <h4>{side === 'in' ? t.leadsHere : t.leadsOn}</h4>
      {groups.length === 0 && <p className="muted">{side === 'in' ? t.nothingBefore : t.nothingAfter}</p>}
      {groups.map((g) => (
        <div className="group" key={g.label}>
          <h5>{g.label}</h5>
          <ul>
            {g.ids.map((id) => (
              <li key={id}>
                <Chip id={id} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** What leads to the part on the left, what it leads to on the right. */
function Connections({ part }: { part: Part }) {
  if (!part.in.length && !part.out.length) return null;
  return (
    <section aria-label={t.connections}>
      <h3>{t.connections}</h3>
      <div className="links">
        <Side side="in" groups={part.in} />
        <div className="centre">
          <span>{part.name}</span>
        </div>
        <Side side="out" groups={part.out} />
      </div>
    </section>
  );
}

function Detail({ id, full, toggle, close, back }: { id: string; full: boolean; toggle: () => void; close: () => void; back: () => void }) {
  const part = parts[id];
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <div className="detail">
      <header>
        <div className="bar">
          <button type="button" className="goback" onClick={back}>
            {t.back}
          </button>
          <p className="kind">{part.kindText}</p>
          <button type="button" className="tool wide" onClick={toggle} aria-pressed={full}>
            {full ? t.half : t.full}
          </button>
          <button type="button" className="tool close" onClick={close}>
            {t.close}
          </button>
        </div>
        <h2 ref={title} tabIndex={-1}>
          {part.name}
          {part.status && <span className="status human">{part.status}</span>}
        </h2>
        {part.purpose && <p className="purpose">{part.purpose}</p>}
      </header>
      <div className="body">
        <Connections part={part} />
        {part.settings.length > 0 && (
          <section aria-label={t.details}>
            <h3>{part.settings.some((s) => s.label === t.needs || s.label === t.gives) ? t.takes : t.details}</h3>
            <dl>
              {part.settings.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>
                    {s.text?.map((x, i) => <p key={i}>{x}</p>)}
                    {s.chips && (
                      <ul className="tags">
                        {s.chips.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </div>
  );
}

function People({ selected }: { selected?: string }) {
  return (
    <div className="page rules">
      <section>
        <h3>{t.peopleTitle}</h3>
        <div className="gates">
          {data.people.map((p) => (
            <div key={p.id} className={p.id === selected ? 'panel selected' : 'panel'}>
              <button type="button" className="person" onClick={() => open(p.id)} data-ref={p.id}>
                <Icon name="person" />
                <b>{parts[p.id].name}</b>
              </button>
              {parts[p.id].purpose && <p className="muted">{parts[p.id].purpose}</p>}
              {([[t.does, p.does], [t.decidesList, p.decides]] as const).map(
                ([label, ids]) =>
                  ids.length > 0 && (
                    <div key={label}>
                      <h4>{label}</h4>
                      <ul className="tags">
                        {ids.map((id) => (
                          <li key={id}>
                            <Chip id={id} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ),
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Rules() {
  const { deciders, checks, limits, loops } = data.rules;
  const card = (id: string, extra: string[], human = false) => (
    <li key={id}>
      <a
        className={human ? 'panel gate' : 'panel'}
        href={address('rules', id)}
        onClick={(e) => (e.preventDefault(), open(id))}
        data-ref={id}
      >
        <b>{parts[id].name}</b>
        {extra.map((x, i) => (
          <span key={i}>{x}</span>
        ))}
      </a>
    </li>
  );
  const setting = (id: string, label: string) => parts[id].settings.find((s) => s.label === label)?.text ?? [];
  return (
    <div className="page rules">
      {deciders.length > 0 && (
        <section>
          <h3>{t.whoDecides}</h3>
          <div className="gates">
            {deciders.map((g) => (
              <div key={g.who} className="approver">
                <h4>{g.who}</h4>
                <ul>{g.ids.map((id) => card(id, parts[id].purpose ? [parts[id].purpose] : [], !!parts[id].status))}</ul>
              </div>
            ))}
          </div>
        </section>
      )}
      {checks.length > 0 && (
        <section>
          <h3>{t.rulesToCheck}</h3>
          <ul className="gates">{checks.map((id) => card(id, setting(id, t.rules)))}</ul>
        </section>
      )}
      {limits.length > 0 && (
        <section>
          <h3>{t.timeLimits}</h3>
          <ul className="gates">{limits.map((id) => card(id, setting(id, t.timeLimit)))}</ul>
        </section>
      )}
      {loops.length > 0 && (
        <section>
          <h3>{t.loopLimits}</h3>
          <ul className="gates">{loops.map((l) => card(l.id, [l.text]))}</ul>
        </section>
      )}
    </div>
  );
}

function App() {
  const [route, setRoute] = useState(() => read(location.hash));
  const [full, setFull] = useState(false);
  const [placed, setPlaced] = useState<Placed>();
  const { view, id } = route;

  useEffect(() => {
    // A narrow screen has its own placing: the other boxes stand below, not beside.
    const narrow = matchMedia(`(max-width: ${embed ? 520 : 700}px)`);
    const lay = () => layout(data, narrow.matches).then(setPlaced);
    lay();
    narrow.addEventListener('change', lay);
    const change = () => setRoute(read(location.hash));
    addEventListener('popstate', change);
    addEventListener('hashchange', change);
    return () => (removeEventListener('popstate', change), removeEventListener('hashchange', change), narrow.removeEventListener('change', lay));
  }, []);
  const close = () => (setFull(false), go(address(view)));
  const back = () => (history.state?.n ? history.back() : close());
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && id) close();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [view, id]);
  useEffect(() => {
    document.querySelector('.views [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.title = `${id ? `${parts[id].name} · ` : ''}${doc!.title}`;
  }, [view, id]);

  return (
    <div className="app">
      {!embed && <div className="top">
        <h1 title={doc!.summary}>{doc!.title}</h1>
        <nav className="views" aria-label={t.viewsLabel}>
          {views.map((v: View) => (
            <a
              key={v}
              href={`#${v}`}
              aria-current={v === view ? 'page' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                setFull(false);
                go(address(v));
              }}
            >
              <b>{t.views[v].name}</b>
              <span>{t.views[v].question}</span>
            </a>
          ))}
        </nav>
        <Search />
      </div>}
      <div className={['work', id && 'with-detail', id && full && 'full'].filter(Boolean).join(' ')}>
        {id && (
          <aside aria-label={t.detail}>
            <Detail key={id} id={id} full={full} toggle={() => setFull(!full)} close={close} back={back} />
          </aside>
        )}
        <main aria-label={t.views[view].question}>
          {view === 'people' ? <People selected={id} /> : view === 'rules' ? <Rules /> : placed && <Canvas key={placed.width} placed={placed} selected={id} />}
          {view === 'flow' && !id && !embed && <Legend />}
        </main>
      </div>
    </div>
  );
}

document.documentElement.lang = doc?.lang ?? 'vi';
// Laid flat, the page is as tall as its drawing: the detail opens beside the box that was chosen.
if (embed) {
  const root = document.documentElement.style;
  addEventListener('click', (e) => (e.target as Element).closest('.react-flow') && root.setProperty('--at', `${e.clientY}px`), true);
  // The outer page says which part of this one is in its window, so that the detail stays inside it.
  addEventListener('message', (e) => {
    if (e.source !== parent || !(e.data?.shownHeight > 0)) return;
    root.setProperty('--shown-top', `${Number(e.data.shownTop)}px`);
    root.setProperty('--shown-height', `${Number(e.data.shownHeight)}px`);
  });
}
createRoot(document.getElementById('root')!).render(doc && doc.items.length ? <App /> : <p className="nothing">{t.empty}</p>);
