// What a drawing must hold, read from the drawn page: labels keep off the words of the cards, every stage
// of the data has a frame with its name, a box stands in the frame of its own stage and in no other, frames
// do not overlap, and nothing covers a frame's name.

/** Returns the faults of the flow shown in `page`, built from `data`. */
export async function faults(page, data) {
  const stageOf = Object.fromEntries(['steps', 'decisions'].flatMap((k) => (data[k] ?? []).map((x) => [x.id, (x.stage ?? '').trim()])));
  const ends = (data.ends ?? []).map((x) => x.id);
  return page.evaluate(({ stageOf, ends }) => {
    const out = new Set();
    const hit = (a, b, m = 0.5) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
    const within = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    const textRects = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].filter((r) => r.width > 0);
    };
    const all = [...document.querySelectorAll('.react-flow__node')].map((n) => {
      const box = n.querySelector('.box');
      return { id: n.dataset.id, r: box.getBoundingClientRect(), box, big: box.classList.contains('big'), title: box.querySelector('.title').textContent.replace(/\s+/g, ''), name: box.querySelector('.head').getBoundingClientRect() };
    });
    // The words and marks of every card, and the badge as a whole.
    const marks = all.flatMap((n) =>
      [...n.box.querySelectorAll('.icon, .title > span, .fact, .subtitle > span, .asks, .pill')].flatMap((el) =>
        (el.matches('svg, .pill') ? [el.getBoundingClientRect()] : textRects(el)).map((r) => ({ r, what: `${n.title}: ${el.textContent}` })),
      ),
    );
    const labels = [...document.querySelectorAll('.react-flow__edgelabel-renderer .label')];
    for (const l of labels) {
      const a = l.getBoundingClientRect();
      for (const { r, what } of marks) if (hit(a, r)) out.add(`label "${l.textContent}" covers ${what}`);
      for (const n of all) if (!n.big && hit(a, n.r, 1)) out.add(`label "${l.textContent}" lies over the box ${n.title}`);
    }
    labels.forEach((l, i) => labels.slice(i + 1).forEach((o) => hit(l.getBoundingClientRect(), o.getBoundingClientRect(), 1) && out.add(`labels "${l.textContent}" and "${o.textContent}" overlap`)));

    const frames = all.filter((n) => n.big);
    const boxes = all.filter((n) => !n.big);
    const squash = (s) => s.normalize('NFC').replace(/\s+/g, '');
    for (const stage of new Set(Object.values(stageOf).filter(Boolean))) if (!frames.some((f) => f.title === squash(stage))) out.add(`the stage "${stage}" has no frame`);
    for (const b of boxes) {
      const id = b.id.split('~')[0];
      const stage = squash(stageOf[id] ?? '');
      if (stage && !frames.some((f) => f.title === stage && within(b.r, f.r))) out.add(`${b.title} is outside a frame of its stage`);
      for (const f of frames) {
        // An end has no stage: it may stand wholly inside a frame, never across its edge.
        const end = (!(id in stageOf) && !!ends.includes(id)) || b.box.classList.contains('bar');
        if (f.title !== stage && hit(f.r, b.r) && !(end && within(b.r, f.r))) out.add(`${b.title} is in or across the frame ${f.title}`);
        if (hit(f.name, b.r)) out.add(`${b.title} covers the name of ${f.title}`);
      }
    }
    frames.forEach((f, i) => frames.slice(i + 1).forEach((g) => hit(f.r, g.r) && out.add(`the frames ${f.title} and ${g.title} overlap`)));
    return [...out];
  }, { stageOf, ends });
}
