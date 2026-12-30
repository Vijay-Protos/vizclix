/* Fly it yourself: one of the six miniature worlds at drone height, eight gates, one clock.
   The drone always moves forward. Point (or drag, or use the arrow keys) to steer; hold the
   button, a second finger or Space for speed. Nothing here can be failed: rooftops lift you over,
   and hands off it finds the next gate by itself. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWorld } from './worlds.js';
import { buildDrone } from './drone.js';

const GATES = 8, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const $ = (s, c) => c.querySelector(s);

export function createFlight(box, key, { small = false } = {}) {
  const canvas = $('canvas', box), gateEl = $('.fly-gate', box), timeEl = $('.fly-time', box), altEl = $('.fly-alt', box), help = $('.fly-help', box), end = $('.fly-end', box), again = $('.fly-again', box), result = $('.fly-result', box);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.75));
  const w = buildWorld(key, { n: 1 }), { scene, spec, kit } = w, R = spec.r * 0.62;
  w.mat.uniforms.uRise.value = 1; w.mat.uniforms.uR.value = spec.r * 1.25;
  scene.background = new THREE.Color(spec.sky);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture; scene.environmentIntensity = 0.9;
  const sun = new THREE.DirectionalLight(spec.sun[0], 2); sun.position.set(5, 6, 5); scene.add(sun);

  const drone = buildDrone(THREE), body = new THREE.Group();
  const size = new THREE.Box3().setFromObject(drone.group).getSize(new THREE.Vector3());
  drone.group.scale.multiplyScalar(0.85 / size.x); body.add(drone.group); scene.add(body);

  // everything solid, as boxes; pieces that move or are thin are left out
  const solid = [...kit.items.box, ...kit.items.cyl, ...kit.items.cone].filter((b) => b.h > 0.45 && b.w > 0.3 && b.w < 30);
  const roof = (x, z, pad) => { let y = 0; for (const b of solid) if (Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad) y = Math.max(y, b.y + b.h); return y; };

  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 160);
  const ringGeo = new THREE.TorusGeometry(0.95, 0.055, 10, 48);
  const gates = Array.from({ length: GATES }, (_, i) => {
    const a = (i + 1) / GATES * Math.PI * 2, rr = R * (0.86 + 0.14 * Math.sin(i * 2.1));
    const p = new THREE.Vector3(Math.sin(a) * rr, 0, Math.cos(a) * rr);
    p.y = clamp(roof(p.x, p.z, 1.1) + 1.3, 1.9 + Math.sin(i * 1.7) * 0.5, 13);
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xede8df, transparent: true, opacity: 0.4 }));
    mesh.position.copy(p); mesh.rotation.y = a + Math.PI / 2; scene.add(mesh);
    return { p, mesh };
  });

  const pos = new THREE.Vector3(), cam = new THREE.Vector3(), look = new THREE.Vector3(), aim = new THREE.Vector3(), v = new THREE.Vector3();
  let yaw = 0, climb = 0, turn = 0, speed = 0, next = 0, t = 0, run = 0, live = false, done = false, raf = 0, last = performance.now(), stopped = false;
  const keys = new Set(); let px = 0, py = 0, fast = false;
  function reset() {
    pos.set(0, 0, R); pos.y = Math.max(2.2, roof(0, R, 0.8) + 1); yaw = Math.atan2(gates[0].p.x - pos.x, gates[0].p.z - pos.z); climb = turn = speed = next = run = 0; live = done = false; px = py = 0;
    cam.set(pos.x - 1.8, pos.y + 2.4, pos.z + 4.6); look.set(pos.x + 0.6, pos.y - 0.2, pos.z - 5); end.hidden = true; help.hidden = false; paint();
  }
  function paint() {
    gates.forEach((g, i) => { g.mesh.visible = i >= next; g.mesh.material.color.set(i === next ? 0xff6b35 : 0xede8df); g.mesh.material.opacity = i === next ? 1 : 0.35; });
    gateEl.textContent = `${next} / ${GATES}`;
  }
  const begin = () => { if (!live && !done) { live = true; help.hidden = true; } };

  const on = (target, type, fn, o) => { target.addEventListener(type, fn, o); off.push(() => target.removeEventListener(type, fn, o)); }, off = [];
  const fingers = new Map();
  const point = (e) => { const r = canvas.getBoundingClientRect(); px = clamp(((e.clientX - r.left) / r.width - 0.5) * 2.4, -1, 1); py = clamp((0.5 - (e.clientY - r.top) / r.height) * 2.4, -1, 1); };
  on(canvas, 'pointermove', (e) => {
    if (e.pointerType === 'mouse') { point(e); return; }
    const s = fingers.get(e.pointerId); if (!s || s.n) return;                       // a thumb steers from where it landed
    px = clamp((e.clientX - s.x) / 80, -1, 1); py = clamp((s.y - e.clientY) / 80, -1, 1);
  });
  on(canvas, 'pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); begin(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, n: fingers.size }); fast = e.pointerType === 'mouse' || fingers.size > 1; });
  const lift = (e) => { fingers.delete(e.pointerId); fast = false; if (e.pointerType !== 'mouse' && !fingers.size) px = py = 0; };
  on(canvas, 'pointerup', lift); on(canvas, 'pointercancel', lift);
  const STEER = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'];
  on(window, 'keydown', (e) => { if (!STEER.includes(e.code) || (done && e.code === 'Space')) return; e.preventDefault(); keys.add(e.code); begin(); });
  on(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', () => { keys.clear(); fast = false; });
  on(again, 'click', () => { reset(); canvas.focus(); });

  function resize() { const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 72 : 58; camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  function step(now) {
    if (stopped) return;
    raf = requestAnimationFrame(step);
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; t += dt;
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), ease = (r) => 1 - Math.exp(-dt * r);
    const sx = clamp(px + k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), -1, 1), sy = clamp(py + k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS'), -1, 1);
    const go = live && !done;
    turn += ((go ? sx : 0) - turn) * ease(5); climb += ((go ? sy : 0) - climb) * ease(5);
    speed += ((go ? (fast || keys.has('Space') ? 6.4 : 3.6) : 0) - speed) * ease(2.2);
    yaw -= turn * 1.7 * dt;
    // hands off, the drone finds the next gate by itself; steering overrides it
    if (go) {
      const g = gates[next].p, to = Math.atan2(g.x - pos.x, g.z - pos.z) - yaw, d = Math.atan2(Math.sin(to), Math.cos(to));
      const free = (1 - Math.abs(sx)) ** 2;
      yaw += clamp(d * 2.6, -2.4, 2.4) * free * dt;
      speed -= speed * Math.min(1, Math.abs(d) / 1.6) * free * 1.8 * dt;              // slow into the turn, so it never circles a gate
      pos.y += clamp((g.y - pos.y) * 1.2, -1.6, 1.6) * (1 - Math.abs(sy)) ** 2 * dt;
    }
    // the edge of the world turns the drone gently home
    const out = Math.hypot(pos.x, pos.z) - spec.r * 0.86;
    if (go && out > 0) { const home = Math.atan2(-pos.x, -pos.z), d = Math.atan2(Math.sin(home - yaw), Math.cos(home - yaw)); yaw += d * clamp(out * 0.8, 0, 1) * 2.4 * dt; }
    v.set(Math.sin(yaw), 0, Math.cos(yaw)); pos.addScaledVector(v, speed * dt);
    pos.y += climb * 3 * dt;
    const floor = Math.max(roof(pos.x, pos.z, 0.35), roof(pos.x + v.x * 0.9, pos.z + v.z * 0.9, 0.3)) + 0.55;
    if (pos.y < floor) pos.y += (floor - pos.y) * ease(9);
    pos.y = clamp(pos.y, 0.5, 15);
    if (go) {
      run += dt;
      const g = gates[next];
      if (pos.distanceTo(g.p) < 1.15) {
        next++; paint();
        if (next === GATES) { done = true; live = false; result.textContent = run.toFixed(1); end.hidden = false; again.focus({ preventScroll: true }); }
      }
    }
    kit.moves.forEach((f) => f(t)); w.write();
    gates.forEach((g, i) => { if (i === next) g.mesh.scale.setScalar(1 + Math.sin(t * 4) * 0.04); });
    body.position.copy(pos); body.position.y += Math.sin(t * 2.2) * 0.03; body.rotation.set(0, yaw, 0);
    drone.group.rotation.x = 0.05 + speed * 0.035 - climb * 0.12; drone.group.rotation.z = turn * 0.42;
    drone.update(dt, 0.9); drone.setLedPulse(t);
    aim.copy(pos).addScaledVector(v, -3.1); aim.y = pos.y + 1.05 - climb * 0.4; aim.y = Math.max(aim.y, roof(aim.x, aim.z, 0.25) + 0.5);
    if (live || done) { cam.lerp(aim, ease(4.5)); look.lerp(aim.copy(pos).addScaledVector(v, 2.6), ease(7)); }
    else { cam.set(pos.x - 1.8 + Math.sin(t * 0.4) * 0.9, pos.y + 2.4, pos.z + 4.6); }   // on the pad: the whole world in view, drone in front
    camera.position.copy(cam); camera.lookAt(look);
    timeEl.textContent = run.toFixed(1) + ' s'; altEl.textContent = String(Math.round(pos.y * 12)).padStart(3, '0') + ' m';
    // which way is the next gate, when it is off screen
    if (go && !done) { const g = gates[next].p, a = Math.atan2(g.x - pos.x, g.z - pos.z) - yaw, d = Math.atan2(Math.sin(a), Math.cos(a)); box.dataset.turn = Math.abs(d) < 0.55 ? '' : d > 0 ? 'left' : 'right'; } else box.dataset.turn = '';
    renderer.render(scene, camera);
  }
  reset(); canvas.focus(); raf = requestAnimationFrame(step);
  return {
    stop() {
      stopped = true; cancelAnimationFrame(raf); off.forEach((f) => f()); ro.disconnect();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { for (const x in m) if (m[x]?.isTexture) m[x].dispose(); m.dispose(); } });
      env.dispose(); pmrem.dispose(); renderer.dispose();
    },
  };
}
