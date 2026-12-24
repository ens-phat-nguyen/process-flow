// The text of a file that was put into the page, shown and never run. It builds React elements only, so that
// HTML in the file stays words on the screen, and it loads nothing: no pictures, and no link can be followed.
import type { ReactNode } from 'react';

/** `code`, **bold**, *slanted*, and links and pictures written out. Underscores stay: forms use them as blanks. */
function inline(text: string): ReactNode[] {
  // A line of thousands of signs is data, not prose: reading marks in it could freeze the page.
  if (text.length > 4000) return [text];
  const out: ReactNode[] = [];
  const marks = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*|(!?)\[([^\]]*)\]\(([^()\s]*(?:\([^()\s]*\))?)[^()]*\)/g;
  let at = 0;
  for (let m; (m = marks.exec(text)); ) {
    out.push(text.slice(at, m.index));
    const key = m.index;
    if (m[1]) out.push(<code key={key}>{m[1]}</code>);
    else if (m[2]) out.push(<strong key={key}>{m[2]}</strong>);
    else if (m[3]) out.push(<em key={key}>{m[3]}</em>);
    else if (m[4]) out.push(<span key={key} className="muted">[{m[5] || m[6]}]</span>);
    else out.push(<span key={key}>{m[5]}{m[6] && m[6] !== m[5] && !m[6].startsWith('#') ? <span className="muted"> ({m[6]})</span> : null}</span>);
    at = marks.lastIndex;
  }
  out.push(text.slice(at));
  return out;
}

const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const FENCE = /^\s*(```|~~~)/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

type Entry = { depth: number; ordered: boolean; number: number; text: string[] };

/** Items one below the other; a deeper one belongs to the one above it. */
function list(entries: Entry[], key: number, level = 0): ReactNode {
  const nodes: ReactNode[] = [];
  let i = 0;
  while (i < entries.length) {
    const e = entries[i];
    let j = i + 1;
    while (j < entries.length && entries[j].depth > e.depth && level < 6) j++;
    const task = /^\[([ xX])\]\s+(.*)$/.exec(e.text[0]);
    const first = task ? task[2] : e.text[0];
    nodes.push(
      <li key={i} className={task ? 'task' : undefined}>
        {task && <span aria-hidden="true">{task[1] === ' ' ? '☐ ' : '☑ '}</span>}
        {task && <span className="sr">{task[1] === ' ' ? '[ ] ' : '[x] '}</span>}
        {inline([first, ...e.text.slice(1)].join(' '))}
        {j > i + 1 && list(entries.slice(i + 1, j), 0, level + 1)}
      </li>,
    );
    i = j;
  }
  return entries[0].ordered ? (
    <ol key={key} start={entries[0].number}>
      {nodes}
    </ol>
  ) : (
    <ul key={key}>{nodes}</ul>
  );
}

export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const out: ReactNode[] = [];
  let i = 0;
  const block = (end: (line: string) => boolean) => {
    const got: string[] = [];
    while (i < lines.length && !end(lines[i])) got.push(lines[i++]);
    return got;
  };
  // A heading block at the top of a file, as skill files have it: shown as it is.
  if (lines[0]?.trim() === '---') {
    const close = lines.indexOf('---', 1);
    if (close > 0) {
      out.push(<pre key="front">{lines.slice(1, close).join('\n')}</pre>);
      i = close + 1;
    }
  }
  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    const heading = HEADING.exec(line);
    if (!line.trim()) i++;
    else if (FENCE.test(line)) {
      const mark = FENCE.exec(line)![1];
      i++;
      out.push(<pre key={key} tabIndex={0}>{block((l) => l.trim().startsWith(mark)).join('\n')}</pre>);
      i++;
    } else if (heading) {
      const H = `h${Math.min(6, heading[1].length + 3)}` as 'h4';
      out.push(<H key={key}>{inline(heading[2])}</H>);
      i++;
    } else if (RULE.test(line)) {
      out.push(<hr key={key} />);
      i++;
    } else if (line.includes('|') && DIVIDER.test(lines[i + 1] ?? '') && (lines[i + 1] ?? '').includes('|')) {
      const head = cells(line);
      i += 2;
      const rows = block((l) => !l.includes('|')).map(cells);
      out.push(
        <div key={key} className="scroll" tabIndex={0}>
          <table>
            <thead>
              <tr>{head.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={n}>{head.map((_, m) => <td key={m}>{inline(r[m] ?? '')}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (ITEM.test(line)) {
      const entries: Entry[] = [];
      while (i < lines.length) {
        const item = ITEM.exec(lines[i]);
        if (item) entries.push({ depth: item[1].replace(/\t/g, '    ').length, ordered: /\d/.test(item[2]), number: parseInt(item[2], 10) || 1, text: [item[3]] });
        else if (lines[i].trim() && /^\s/.test(lines[i])) entries[entries.length - 1].text.push(lines[i].trim());
        else if (!(!lines[i].trim() && ITEM.test(lines[i + 1] ?? ''))) break;
        i++;
      }
      out.push(list(entries, key));
    } else if (line.startsWith('>')) {
      out.push(<blockquote key={key}>{block((l) => !l.startsWith('>')).map((l, n) => <p key={n}>{inline(l.replace(/^>\s?/, ''))}</p>)}</blockquote>);
    } else {
      // Lines of a paragraph keep their breaks: a form written line by line stays one.
      const first = lines[i++];
      const rest = block((l) => !l.trim() || FENCE.test(l) || HEADING.test(l) || ITEM.test(l) || RULE.test(l) || l.startsWith('>') || l.startsWith('|'));
      out.push(<p key={key}>{[first, ...rest].flatMap((l, n) => [n ? <br key={`br${n}`} /> : null, ...inline(l)])}</p>);
    }
  }
  return <>{out}</>;
}
