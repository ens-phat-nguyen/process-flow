// The page: navigation and search on top, one view below, and the detail of a part beside it.
// People only view; all text is escaped by React.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, PersonMark } from './canvas.tsx';
import { layout, type Placed } from './layout.ts';
import { Markdown } from './markdown.tsx';
import type { Grid, Group, Model, Part, TabView } from './model.ts';
import { address, ROLE_ICON, tabIcon, tabOf, Chip, data, doc, embed, go, Icon, open, parts, read, views, type View } from './shared.tsx';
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
    all: data.blocks.length > 0,
    file: data.nodes.some((n) => n.file),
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
      {used.all && (
        <li>
          <span className="key-bar" /> {t.legendAll}
        </li>
      )}
      {used.file && (
        <li>
          <Icon name="file" /> {t.hasFile}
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

function Side({ side, groups, entry }: { side: 'in' | 'out'; groups: Group[]; entry: boolean }) {
  return (
    <div className={`side ${side}`}>
      <h4>{entry ? (side === 'in' ? t.usedIn : t.linkedTo) : side === 'in' ? t.leadsHere : t.leadsOn}</h4>
      {groups.length === 0 && <p className="muted">{entry ? (side === 'in' ? t.notUsed : t.noOther) : side === 'in' ? t.nothingBefore : t.nothingAfter}</p>}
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

/** The text of the files a part holds, as copied into the page. Nothing in it runs or loads. */
function Files({ part }: { part: Part }) {
  return (
    <>
      {part.files!.map((f, i) => (
        <section key={i} className="file" aria-label={f.from || f.name} tabIndex={-1}>
          <h3>{t.file}</h3>
          <p className="muted">{t.copied(f.from || f.name, t.day(f.copied))}</p>
          {f.partial && <p className="muted">{t.partial}</p>}
          <div className="sheet">{/\.(md|markdown)$/i.test(f.name) ? <Markdown text={f.text} /> : <pre className="plain-text">{f.text}</pre>}</div>
        </section>
      ))}
    </>
  );
}

/** What leads to the part on the left, what it leads to on the right. */
function Connections({ part }: { part: Part }) {
  if (!part.in.length && !part.out.length) return null;
  return (
    <section aria-label={t.connections}>
      <h3>{t.connections}</h3>
      <div className="links">
        <Side side="in" groups={part.in} entry={part.kind === 'entry'} />
        <div className="centre">
          <span>{part.name}</span>
        </div>
        <Side side="out" groups={part.out} entry={part.kind === 'entry'} />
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
        {!!part.uses?.length && (
          <button type="button" className="show-flow" onClick={() => go(address('flow', id, true))}>
            <Icon name="search" />
            {t.showInFlow}
          </button>
        )}
        {part.files?.map((f, i) => (
          <button key={i} type="button" className="show-flow read-file" onClick={(e) => {
            // Only the panel scrolls: scrollIntoView would move the whole page too.
            const body = e.currentTarget.closest('.body')!;
            const to = body.querySelectorAll<HTMLElement>('.file')[i];
            // Laid flat inside another page, it is the box around the panel that scrolls.
            const box = embed ? body.closest('aside')! : body;
            box.scrollTop += to.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
            to.focus({ preventScroll: true });
          }}>
            <Icon name="file" />
            {t.readFile(f.from || f.name)}
          </button>
        ))}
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
                    {s.links && (
                      <ul className="tags links-to">
                        {s.links.map((l) => (
                          <li key={l}>
                            <Chip id={l} />
                          </li>
                        ))}
                      </ul>
                    )}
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
        {!!part.files?.length && <Files part={part} />}
      </div>
    </div>
  );
}

function People({ selected }: { selected?: string }) {
  // One kind: one list. Several: grouped by what each one is.
  const mixed = data.kinds.length > 1;
  const cards = (list: Model['people']) => (
    <div className="gates">
      {list.map((p) => (
        <div key={p.id} className={p.id === selected ? 'panel selected' : 'panel'}>
          <button type="button" className="person" onClick={() => open(p.id)} data-ref={p.id}>
            <Icon name={ROLE_ICON[parts[p.id].role!]} />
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
  );
  return (
    <div className="page rules">
      <section>
        <h3>{t.peopleTitle}</h3>
        {!mixed
          ? cards(data.people)
          : data.kinds.map((kind) => (
              <div key={kind} className="kind-group">
                <h4>{t.whoGroup[kind]}</h4>
                {cards(data.people.filter((p) => parts[p.id].role === kind))}
              </div>
            ))}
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

/** An extra tab as a grid: its things down the side, what they are linked to across the top, a dot where they meet. */
function GridView({ view, grid, selected }: { view: TabView; grid: Grid; selected?: string }) {
  // The column under the pointer or the keyboard, so that the eye can follow it down.
  const [at, setAt] = useState('');
  const follow = (id: string) => ({ onPointerEnter: () => setAt(id), onPointerLeave: () => setAt(''), onFocus: () => setAt(id), onBlur: () => setAt('') });
  const lit = (id: string) => [at === id && 'at', selected === id && 'selected'].filter(Boolean).join(' ') || undefined;
  return (
    <div className="page rules gridpage">
      <section>
        <h3 id="grid-title">{view.question || view.name}</h3>
        <p className="muted">{t.dot}</p>
      </section>
      <div className="grid-wrap" role="region" aria-labelledby="grid-title" tabIndex={0}>
        <table className="grid">
          <thead>
            <tr>
              <td />
              {grid.columns.map((c) => (
                <th key={c} scope="col" className={lit(c)} {...follow(c)}>
                  <button type="button" onClick={() => open(c)} data-ref={c}>
                    {parts[c].name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {grid.groups.map((g, n) => (
            <tbody key={n}>
              {g.label && (
                <tr className="group-row">
                  <th scope="rowgroup" colSpan={grid.columns.length + 1}>
                    <span>{g.label}</span>
                  </th>
                </tr>
              )}
              {g.rows.map((r) => (
                <tr key={r.id} className={r.id === selected ? 'selected' : undefined}>
                  <th scope="row">
                    <button type="button" onClick={() => open(r.id)} data-ref={r.id}>
                      {parts[r.id].name}
                      {!!parts[r.id].files?.length && <Icon name="file" label={t.hasFile} />}
                    </button>
                  </th>
                  {grid.columns.map((c) => (
                    <td key={c} className={lit(c)} {...follow(c)}>
                      {r.on.includes(c) && (
                        <button type="button" className="dot" onClick={() => open(r.id)} aria-label={t.linked(parts[r.id].name, parts[c].name)} title={t.linked(parts[r.id].name, parts[c].name)}>
                          <span />
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

/** An extra tab: a card for each thing, with what it is linked to, grouped by kind. */
function Things({ view, selected }: { view: View; selected?: string }) {
  const tab = tabOf(view)!;
  if (tab.grid) return <GridView view={tab} grid={tab.grid} selected={selected} />;
  return (
    <div className="page rules">
      <section>
        <h3>{tab.question || tab.name}</h3>
        <ul className="gates things">
          {tab.entries.map((id) => {
            const p = parts[id];
            const facts = p.settings.filter((s) => s.text);
            return (
              <li key={id} className={id === selected ? 'panel selected' : 'panel'}>
                <button type="button" className="person" onClick={() => open(id)} data-ref={id}>
                  <Icon name={tabIcon(p.icon)} />
                  <b>{p.name}</b>
                  {!!p.files?.length && <Icon name="file" label={t.hasFile} />}
                </button>
                {p.purpose && <p className="muted">{p.purpose}</p>}
                {facts.length > 0 && (
                  <dl className="facts">
                    {facts.map((f, i) => (
                      <div key={i}>
                        <dt>{f.label}</dt>
                        <dd>{f.text![0]}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {[...p.in, ...p.out].map((g) => (
                  <div key={g.label}>
                    <h4>{g.label}</h4>
                    <ul className="tags">
                      {g.ids.map((other) => (
                        <li key={other}>
                          <Chip id={other} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** Slides the row of tabs, and nothing else, until the current one is whole. */
function reveal(el: HTMLElement) {
  const a = el.querySelector('[aria-current]');
  if (!a) return;
  const [box, r] = [el.getBoundingClientRect(), a.getBoundingClientRect()];
  if (r.left < box.left) el.scrollLeft += Math.floor(r.left - box.left);
  else if (r.right > box.right) el.scrollLeft += Math.ceil(r.right - box.right);
}

/** The tabs. Those that do not fit are to the side: an arrow says so, and no name is shown half. */
function Tabs({ view, choose }: { view: View; choose: (v: View) => void }) {
  const nav = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = nav.current!;
    const look = () => {
      const box = el.getBoundingClientRect();
      for (const a of el.querySelectorAll('a')) {
        const r = a.getBoundingClientRect();
        a.classList.toggle('half', r.width <= box.width && (r.left < box.left - 1 || r.right > box.right + 1));
      }
      setMore({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    };
    // The arrows take room when they appear: the current tab is brought back into what is left.
    const size = new ResizeObserver(() => (reveal(el), look()));
    size.observe(el);
    el.addEventListener('scroll', look);
    document.fonts?.ready.then(look);
    return () => (size.disconnect(), el.removeEventListener('scroll', look));
  }, []);
  useEffect(() => reveal(nav.current!), [view]);
  const slide = (by: number) => nav.current!.scrollBy({ left: by * Math.max(160, nav.current!.clientWidth * 0.8), behavior: 'smooth' });
  const arrow = (side: 'left' | 'right') => (
    <button type="button" className={`slide ${side}`} aria-label={side === 'left' ? t.moreLeft : t.moreRight} hidden={!more.left && !more.right} disabled={!more[side]} onClick={() => slide(side === 'left' ? -1 : 1)}>
      {side === 'left' ? '‹' : '›'}
    </button>
  );
  return (
    <div className="tabbar">
      {arrow('left')}
      <nav className="views" ref={nav} aria-label={t.viewsLabel}>
        {views.map((v: View) => {
          const own = tabOf(v);
          const words = own ?? t.views[v as 'flow'];
          return (
            <a
              key={v}
              href={`#${v}`}
              aria-current={v === view ? 'page' : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey) return;
                e.preventDefault();
                choose(v);
              }}
            >
              <b>
                {own && <Icon name={tabIcon(own.icon)} />}
                {words.name}
              </b>
              <span>{words.question}</span>
            </a>
          );
        })}
      </nav>
      {arrow('right')}
    </div>
  );
}

function App() {
  const [route, setRoute] = useState(() => read(location.hash));
  const [full, setFull] = useState(false);
  const [placed, setPlaced] = useState<Placed>();
  const { view, id, mark } = route;
  const shown = mark ? undefined : id;
  const words = tabOf(view) ?? t.views[view as 'flow'];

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
    document.title = `${id ? `${parts[id].name} · ` : ''}${doc!.title}`;
  }, [view, id]);

  return (
    <div className="app">
      {!embed && <div className={data.tabs.length ? 'top many' : 'top'}>
        <h1 title={doc!.summary}>{doc!.title}</h1>
        <Tabs view={view} choose={(v) => (setFull(false), go(address(v)))} />
        <Search />
      </div>}
      <div className={['work', shown && 'with-detail', shown && full && 'full'].filter(Boolean).join(' ')}>
        {shown && (
          <aside aria-label={t.detail}>
            <Detail key={shown} id={shown} full={full} toggle={() => setFull(!full)} close={close} back={back} />
          </aside>
        )}
        <main aria-label={words.question || words.name}>
          {tabOf(view) ? <Things key={view} view={view} selected={id} /> : view === 'people' ? <People selected={id} /> : view === 'rules' ? <Rules /> : placed && <Canvas key={placed.width} placed={placed} selected={id} />}
          {mark && (
            <p className="marked">
              <Icon name={tabIcon(parts[id!].icon)} />
              <button type="button" className="what" onClick={() => go(address('flow', id))}>
                <b>{parts[id!].name}</b>
                <span>{t.places(parts[id!].uses!.length)}</span>
              </button>
              <button type="button" className="tool" onClick={close}>
                {t.close}
              </button>
            </p>
          )}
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
