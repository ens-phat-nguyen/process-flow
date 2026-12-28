// Language, the hero diagram, the install answers, copying and the video. No storage, no requests elsewhere.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  // The address can name a language; otherwise the browser's first Vietnamese or English wins.
  const asked = new URLSearchParams(location.search).get('lang');
  const first = (navigator.languages || [navigator.language]).map((l) => l.slice(0, 2)).find((l) => l === 'vi' || l === 'en');
  let lang = asked === 'vi' || asked === 'en' ? asked : first || 'en';
  root.lang = lang;

  addEventListener('DOMContentLoaded', () => {
    const $$ = (s) => [...document.querySelectorAll(s)];
    const titles = { vi: 'process-flow: Kể công việc chạy ra sao. Nhận về sơ đồ.', en: document.title };

    let moved = false;
    for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, () => (moved = true), { passive: true, once: true });

    // A diagram page is loaded only for the language in view, and is as tall as it says it is.
    const load = () => $$('iframe[lang]').forEach((f) => f.lang === lang && !f.src && (f.src = f.dataset.src));
    addEventListener('message', (e) => {
      const frame = $$('iframe').find((f) => f.contentWindow === e.source);
      if (frame && e.data && e.data.flowHeight > 0) {
        // Arriving at a section: the diagram above it grows after the jump, so jump again.
        setTimeout(() => !moved && location.hash && document.querySelector(location.hash)?.scrollIntoView({ behavior: 'instant' }), 0);
        frame.style.height = `${Math.min(e.data.flowHeight, 4000)}px`;
        tell();
      }
    });
    // Each diagram is told which part of it is in the window: its detail panel opens inside that part.
    const tell = () =>
      $$('iframe[lang]').forEach((f) => {
        const r = f.getBoundingClientRect();
        const shownHeight = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
        // With only a strip in view, an open panel keeps its size and scrolls away with the page.
        if (shownHeight >= 240) f.contentWindow?.postMessage({ shownTop: Math.max(0, -r.top), shownHeight }, '*');
      });
    addEventListener('scroll', tell, { passive: true });
    addEventListener('resize', tell);

    const video = document.querySelector('#video video');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    // Nothing of the video is fetched until it is near the screen.
    let near = false;
    const film = () => {
      if (!window.SHOW_VIDEO) return;
      video.setAttribute('aria-label', lang === 'vi' ? 'Video không tiếng, có phụ đề' : 'Silent video with captions');
      if (!near || video.getAttribute('src') === `media/demo-${lang}.mp4`) return;
      video.poster = `media/poster-${lang}.jpg`;
      video.src = `media/demo-${lang}.mp4`;
      if (!still.matches) video.play().catch(() => {});
    };
    if (window.SHOW_VIDEO) {
      document.getElementById('video').hidden = false;
      const watch = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          near = true;
          watch.disconnect();
          film();
        },
        { rootMargin: '400px 0px' },
      );
      watch.observe(document.querySelector('#video .screen'));
    }
    if (video) {
      const play = document.querySelector('#video .play');
      const mark = () => play.classList.toggle('playing', !video.paused);
      video.addEventListener('play', mark);
      video.addEventListener('pause', mark);
      play.addEventListener('click', () => (video.paused ? video.play() : video.pause()));
      still.addEventListener('change', () => still.matches && video.pause());
    }

    const show = () => {
      root.lang = lang;
      document.title = titles[lang];
      $$('[data-set]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.set === lang));
      load();
      film();
    };
    $$('[data-set]').forEach((b) =>
      b.addEventListener('click', () => {
        lang = b.dataset.set;
        const url = new URL(location.href);
        url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);
        show();
      }),
    );

    const more = document.querySelector('.more');
    more.addEventListener('click', () => {
      more.setAttribute('aria-expanded', more.closest('figure').classList.toggle('all'));
      more.hidden = true;
    });

    // What was typed opens over the page. Without this script it still does, as a popover.
    $$('.said-box').forEach((box) => {
      if (!box.showModal) return;
      const open = document.querySelector(`.read[popovertarget=${box.id}]`);
      const shut = box.querySelector('.shut');
      for (const el of [box, open, shut]) ['popover', 'popovertarget', 'popovertargetaction'].forEach((a) => el.removeAttribute(a));
      open.addEventListener('click', () => box.showModal());
      shut.addEventListener('click', () => box.close());
      // A click beside the window closes it.
      box.addEventListener('click', (e) => e.target === box && box.close());
    });

    const tabs = $$('[role=tab]');
    const choose = (tab) =>
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => choose(tab));
      tab.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const next = tabs[(to + tabs.length) % tabs.length];
        choose(next);
        next.focus();
      });
    });
    choose(tabs[0]);

    $$('.copy').forEach((button) =>
      button.addEventListener('click', async () => {
        const text = button.parentElement.querySelector(`.say [lang=${lang}]`);
        const status = document.getElementById('copied');
        try {
          await navigator.clipboard.writeText(text.textContent);
          status.textContent = lang === 'vi' ? 'Đã chép.' : 'Copied.';
        } catch {
          // No clipboard here (a page opened from disk in some browsers): select the sentence instead.
          getSelection().selectAllChildren(text);
          status.textContent = lang === 'vi' ? 'Đã chọn câu, hãy chép bằng bàn phím.' : 'Sentence selected, copy it with the keyboard.';
        }
        button.classList.add('done');
        setTimeout(() => button.classList.remove('done'), 1600);
      }),
    );
    show();
  });
})();
