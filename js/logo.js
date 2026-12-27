// The animated wordmark. The X of the logo is a quadcopter seen from above: it flies in, its light
// writes the letters below it, then it tips up to face the viewer and lands as the last letter.
// Everything is drawn from one clock value (draw(ms)), over the logo's own paths, so the last
// frame is exactly the approved logo.
const NS = 'http://www.w3.org/2000/svg';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const out = (x) => 1 - Math.pow(1 - x, 3);
const mix = (a, b, t) => a + (b - a) * t;
const glide = (x) => x + x * x - x * x * x;                 // arrives already flying, brakes to a full stop
const swell = (x) => Math.sin(x * Math.PI) ** 2;           // up and back with no jolt at either end
const X = 419.6, Y = 142.5;                                 // centre of the X
const TIPS = [[-23, -27], [23, -27], [-23, 27], [23, 27]];  // its four arm ends
export const LANDED = 1750;                                 // the logo is complete (story time, see PACE)
const PACE = 0.64;                                          // story time per real ms: lower is slower
let uid = 0;

function el(name, attrs, parent) {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
function rotors(parent) {
  return TIPS.map(([x, y], i) => {
    const g = el('g', { transform: `translate(${x} ${y})` }, parent);
    const spin = el('g', { class: 'rotor' + (i % 3 ? ' ccw' : '') }, g);
    el('circle', { r: 13, fill: 'currentColor', 'fill-opacity': 0.08 }, spin);
    el('circle', { r: 13, fill: 'none', stroke: 'var(--ember)', 'stroke-width': 1.3, 'stroke-dasharray': '27 13.8' }, spin);
    return spin;
  });
}
// the X on its own origin, so it can turn about its centre
function xGroup(pair, parent) {
  const g = el('g', { transform: `translate(${X} ${Y})` }, parent);
  const body = el('g', { class: 'lx' }, g);
  const r = el('g', { class: 'rotors' }, body);
  const mark = el('g', { transform: `translate(${-X} ${-Y})` }, body);
  pair.forEach((p) => mark.appendChild(p));
  return { g, body, r, mark, spins: rotors(r) };
}

// header: the logo stays still; pointing at it spins the rotors up (css .brand:hover)
export function hoverLogo(svg) { xGroup([...svg.querySelectorAll('path')].slice(6), svg); }

// where the aircraft is at a given moment
function pose(t) {
  const go = glide(seg(t, 0, 1560)), land = seg(t, 1080, 1700), l = inOut(land);
  const x = mix(-40, X, go) + swell(land) * 5;
  return {
    x, y: mix(mix(40, 92, out(seg(t, 0, 620))), Y, l) + Math.sin(t / 130) * 1.6 * (1 - l),
    size: mix(mix(1.75, 0.8, out(seg(t, 0, 900))), 1, l) * (1 + 0.07 * swell(seg(t, 1560, 2060))),
    flat: mix(0.36, 1, l) + 0.05 * swell(seg(t, 1450, 1900)), tilt: mix(13, 0, inOut(seg(t, 850, 1450))), yaw: mix(-200, 0, out(seg(t, 0, 1700))),
  };
}

export function animatedLogo(svg) {
  const id = 'vl' + (++uid);
  const paths = [...svg.querySelectorAll('path')], letters = paths.slice(0, 6), pair = paths.slice(6);
  const defs = el('defs', {}, svg);
  const clip = el('clipPath', { id: id + 'c' }, defs);
  letters.forEach((p) => clip.appendChild(p.cloneNode()));
  const ghost = el('g', { opacity: 0.09 }, svg);
  letters.forEach((p) => ghost.appendChild(p));
  // the letters: hot where the light has just passed, cooling to the logo colour behind it
  const ink = el('linearGradient', { id: id + 'i', gradientUnits: 'userSpaceOnUse', y1: 0, y2: 0 }, defs);
  [[0, 'currentColor', 1], [0.55, 'var(--ember)', 1], [0.86, '#FFD9C4', 1], [1, '#FFD9C4', 0]]
    .forEach(([o, c, a]) => el('stop', { offset: o, style: `stop-color:${c};stop-opacity:${a}` }, ink));
  el('rect', { x: 96, y: 108, width: 296, height: 68, fill: `url(#${id}i)`, 'clip-path': `url(#${id}c)` }, svg);
  const beamInk = el('linearGradient', { id: id + 'b', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  [[0, 0.55], [1, 0]].forEach(([o, a]) => el('stop', { offset: o, style: `stop-color:var(--ember);stop-opacity:${a}` }, beamInk));
  const beam = el('polygon', { fill: `url(#${id}b)` }, svg);
  const trailInk = el('linearGradient', { id: id + 't', gradientUnits: 'userSpaceOnUse', y1: 0, y2: 0 }, defs);
  [[0, 0], [1, 0.95]].forEach(([o, a]) => el('stop', { offset: o, style: `stop-color:var(--ember);stop-opacity:${a}` }, trailInk));
  const trail = el('path', { fill: 'none', stroke: `url(#${id}t)`, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, svg);
  const rings = [0, 1].map(() => el('circle', { cx: X, cy: Y, fill: 'none', stroke: 'var(--ember)' }, svg));
  const craft = xGroup(pair, svg);

  function draw(t) {
    const p = pose(t), landed = seg(t, 1500, LANDED), heat = 1 - seg(t, 1560, 2100);
    craft.g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.tilt}) scale(${p.size} ${p.size * p.flat}) rotate(${p.yaw})`);
    craft.r.setAttribute('opacity', 1 - seg(t, 1480, 1720));
    craft.spins.forEach((s, i) => s.setAttribute('transform', `rotate(${(i % 3 ? -1 : 1) * t * 1.9}) scale(${1 - 0.6 * landed})`));
    craft.mark.style.color = t > 1400 && heat > 0 ? `color-mix(in srgb, var(--ember) ${Math.round(heat * seg(t, 1400, 1560) * 100)}%, var(--logo-ink, var(--bone)))` : '';
    const front = p.x + 14 + 150 * seg(t, 1150, LANDED), hot = 120;
    ink.setAttribute('x1', front - hot); ink.setAttribute('x2', front);
    const b = 1 - seg(t, 1080, 1300);
    beam.setAttribute('opacity', b);
    if (b) beam.setAttribute('points', `${p.x - 5},${p.y + 5} ${p.x + 5},${p.y + 5} ${p.x + 32},172 ${p.x - 32},172`);
    let d = ''; const t0 = Math.max(0, t - 420);
    for (let i = 0; i <= 22; i++) { const q = pose(mix(t0, t, i / 22)); d += `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }
    trail.setAttribute('d', d);
    trailInk.setAttribute('x1', pose(t0).x); trailInk.setAttribute('x2', p.x + 0.1);
    trail.setAttribute('opacity', 1 - seg(t, 1250, 1600));
    rings.forEach((r, i) => {
      const k = seg(t, 1600 + i * 130, 2250 + i * 130);
      r.setAttribute('r', 24 + out(k) * 50); r.setAttribute('stroke-width', 1.6 * (1 - k)); r.setAttribute('opacity', k ? 0.8 * (1 - k) : 0);
    });
  }
  draw(0);
  svg.classList.add('live');
  return { draw };
}

// the opening: play on the loader, wait there until the page is ready, then hand the logo to the header
export function playOpening({ loader, svg, target, ready, onLeave, onDone, speed = 1 }) {
  const { draw } = animatedLogo(svg);
  const root = document.documentElement;
  let t = 0, last = 0, leave = -1, from = null, to = null, over = false;
  root.classList.add('logo-flying');
  const HOLD = 2150, MOVE = 780;
  function end() {
    if (over) return;
    over = true;
    if (leave < 0) onLeave();
    svg.style.transform = '';
    root.classList.remove('logo-flying');
    loader.classList.add('done');
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((n) => removeEventListener(n, skip));
    onDone();
  }
  // any sign of impatience jumps to the finished logo and lets the visitor in
  function skip() { if (t < HOLD) t = HOLD; }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((n) => addEventListener(n, skip, { passive: true }));
  function frame(now) {
    if (over) return;
    t += Math.min(last ? now - last : 0, 40) * PACE * speed;   // a slow frame delays the story, it never skips it
    last = now;
    if (t < 2400 + 40 * speed) draw(t);   // complete and still from here on
    loader.classList.toggle('landed', t > 1600);
    if (leave < 0 && t >= HOLD && ready()) {
      leave = t; from = svg.getBoundingClientRect(); to = target.getBoundingClientRect();
      loader.classList.add('leaving');
      onLeave();
    }
    if (leave >= 0) {
      const k = inOut(clamp((t - leave) / MOVE));
      svg.style.transform = `translate(${(to.left - from.left) * k}px,${(to.top - from.top) * k}px) scale(${mix(1, to.width / from.width, k)})`;
      if (t - leave >= MOVE) return end();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { end };
}

// a logo further down the page: plays once, when it is properly in view
export function playOnView(svg) {
  const { draw } = animatedLogo(svg);
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    let t = 0, last = 0;
    requestAnimationFrame(function frame(now) {
      t += Math.min(last ? now - last : 0, 40) * PACE; last = now;
      draw(t);
      if (t < 2500) requestAnimationFrame(frame);
    });
  }, { threshold: 0.75 });
  io.observe(svg);
}
