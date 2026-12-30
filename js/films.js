/* The deeper layer of the page:
   - the showreel (plays, muted, while it is on screen)
   - the raw-to-final slider
   - the six film pages a world tile opens into, each reachable at #film-<name>
   - the door to "Fly it yourself" (js/flight.js, loaded only when asked for) */
import { track } from './analytics.js';
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function mountFilms({ reduce, small, worlds, pause, resume }) {
  const cover = (v) => { if (!v.poster && v.dataset.poster) v.poster = v.dataset.poster; };
  const load = (v) => { cover(v); if (!v.src && v.dataset.src) v.src = v.dataset.src; return v; };
  // cover pictures wait until their section is a screen or so away, so they never compete with the opening
  const near = (target, videos) => {
    if (!target) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); videos.forEach(cover); } }, { rootMargin: '150% 0px' });
    io.observe(target);
  };
  near($('#reel'), $$('#reel video'));
  near($('.worlds'), $$('#film video'));

  /* ---------- showreel ---------- */
  const reel = $('#reel');
  if (reel) {
    const v = $('video', reel), btn = $('button', reel), word = $('.reel-word', reel);
    let held = reduce;                                            // the visitor's own pause wins over scrolling
    const show = () => { reel.classList.toggle('on', !v.paused); word.textContent = v.paused ? 'Play Reel' : 'Pause'; };
    const go = () => load(v).play().catch(() => {});
    v.addEventListener('play', show); v.addEventListener('pause', show);
    btn.addEventListener('click', () => { held = !v.paused; if (held) v.pause(); else go(); });
    new IntersectionObserver(([e]) => { if (!e.isIntersecting) v.pause(); else if (!held && !document.querySelector('dialog[open]')) go(); }, { threshold: 0.35 }).observe(reel);
  }

  /* ---------- raw to final ---------- */
  const cmp = $('#compare');
  if (cmp) {
    const stage = $('.cmp-stage', cmp), range = $('input', cmp), sets = $$('.cmp-set', cmp), tabs = $$('.cmp-tabs button', cmp);
    const set = (n) => { range.value = n; stage.style.setProperty('--x', n + '%'); };
    range.addEventListener('input', () => { touched = true; set(+range.value); });
    let touched = false;
    tabs.forEach((t, i) => t.addEventListener('click', () => {
      tabs.forEach((o, k) => { o.setAttribute('aria-pressed', k === i); sets[k].hidden = k !== i; });
      touched = false; sweep();
    }));
    // drag anywhere on the picture; a vertical swipe still scrolls the page
    const at = (e) => { const r = stage.getBoundingClientRect(); touched = true; set(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))); };
    stage.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); range.focus({ preventScroll: true }); stage.setPointerCapture(e.pointerId); at(e); });
    stage.addEventListener('pointermove', (e) => { if (stage.hasPointerCapture(e.pointerId)) at(e); });
    // it opens itself once, so the idea is clear before anyone touches it
    function sweep() {
      if (reduce) return set(50);
      const t0 = performance.now();
      const step = (now) => {
        if (touched) return;
        const u = Math.min(1, (now - t0) / 1800), k = 1 - (1 - u) ** 3;
        set(96 - 46 * k);
        if (u < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); sweep(); } }, { threshold: 0.45 });
    io.observe(stage);
  }

  /* ---------- the film pages ---------- */
  const film = $('#film'), pages = $$('.fp', film);
  let from = null, now = null;
  const keyOf = (hash) => { const m = /^#film-([a-z]+)$/.exec(hash); return m && pages.some((p) => p.dataset.film === m[1]) ? m[1] : null; };
  const setHash = (h) => { try { history.replaceState(null, '', h); } catch (_) { /* sandboxed frames may refuse */ } };

  function show(key) {
    now = key;
    for (const p of pages) {
      const on = p.dataset.film === key, v = $('video', p);
      p.hidden = !on;
      if (!on) { v.pause(); continue; }
      film.setAttribute('aria-labelledby', $('h2', p).id);
      load(v).currentTime = 0;
      if (!reduce) v.play().catch(() => {});
    }
    film.scrollTop = 0;
    setHash('#film-' + key);
    track('film_open', { film: key });
  }
  async function open(key, tile) {
    if (film.open || !key) return;
    from = tile || $(`.world[data-world="${key}"]`);
    const r = tile && tile.getBoundingClientRect();
    if (r && !reduce) {                                           // dive into the miniature, then open out of its window
      worlds()?.dive(key);
      pause();
      await wait(620);
      film.style.setProperty('--from', `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px)`);
    } else { pause(); film.style.setProperty('--from', 'inset(0)'); }
    if (film.open) return;
    film.showModal();
    show(key);
  }
  film.addEventListener('close', () => {
    pages.forEach((p) => $('video', p).pause());
    worlds()?.dive(null); resume(); setHash('#services');
    if (from) from.focus({ preventScroll: true });
    from = now = null;
  });
  $$('[data-film-close]', film).forEach((b) => b.addEventListener('click', () => film.close()));
  $$('[data-film-next]', film).forEach((b) => b.addEventListener('click', () => { show(b.dataset.filmNext); film.focus(); }));
  $$('.world').forEach((t) => t.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    open(t.dataset.world, t);
  }));
  // a shared link opens straight into its world
  if (keyOf(location.hash)) open(keyOf(location.hash));
  addEventListener('hashchange', () => { const k = keyOf(location.hash); if (k && k !== now) { if (film.open) show(k); else open(k); } });

  /* ---------- fly it yourself ---------- */
  const box = $('#fly');
  let flight = null;
  $$('[data-fly]').forEach((b) => b.addEventListener('click', async (e) => {
    e.preventDefault();
    if (box.open) return;
    const wasOpen = film.open;
    if (!wasOpen) pause();
    box.showModal(); box.classList.add('loading');
    pages.forEach((p) => $('video', p).pause());
    track('fly_open', { world: b.dataset.fly });
    try {
      const { createFlight } = await import('./flight.js');
      if (!box.open) return;
      flight = createFlight(box, b.dataset.fly, { small });
    } catch (_) { $('.fly-help', box).textContent = 'This device cannot run the 3D flight.'; }
    box.classList.remove('loading');
  }));
  box.addEventListener('close', () => {
    flight?.stop(); flight = null;
    if (film.open) { const p = pages.find((o) => !o.hidden); if (p && !reduce) $('video', p).play().catch(() => {}); } else resume();
  });
  $$('[data-fly-close]', box).forEach((b) => b.addEventListener('click', () => box.close()));
}
