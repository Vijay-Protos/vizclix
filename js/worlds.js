/* What We Film: six small worlds seen from the drone, one per grid tile.

   Each world is a miniature built from boxes and cylinders and lit for its own hour of the day.
   One WebGL canvas sits behind the grid and draws every visible tile through its own scissor
   window. A world rises out of its ground plan as the tile scrolls in; pointing at a tile brings
   the camera down closer. With reduced motion each world is one still, finished frame. */
import * as THREE from 'three';

const C = {
  ember: 0xff6b35, bone: 0xede8df, blue: 0x7c93ad, indigo: 0x3a4ba8, violet: 0x7a45b8,
  slab: 0x2a303a, dark: 0x171b22, steel: 0x4a5463, warm: 0xffc58c, white: 0xfff1dc, red: 0xff4030,
};
const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const VS = /* glsl */`
  attribute vec3 aCol; attribute vec3 aOpt;   // aOpt: window share, glow, rise delay
  uniform float uRise;
  varying vec3 vP, vN, vCol; varying vec2 vOpt; varying float vTop;
  void main() {
    vec4 w = instanceMatrix * vec4(position, 1.0);
    float k = clamp(uRise * 1.7 - aOpt.z * 0.7, 0.0, 1.0);
    k = 1.0 - pow(1.0 - k, 3.0);
    vP = w.xyz; vTop = position.y;
    w.y *= k;
    vN = normalize(mat3(instanceMatrix) * normal); vCol = aCol; vOpt = aOpt.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FS = /* glsl */`
  uniform vec3 uSky, uSun, uAmb, uDir, uWin; uniform float uR;
  varying vec3 vP, vN, vCol; varying vec2 vOpt; varying float vTop;
  float h1(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  void main() {
    vec3 n = normalize(vN);
    vec3 c = vCol * (uAmb * (0.7 + 0.3 * n.y) + uSun * max(dot(n, uDir), 0.0));
    if (vOpt.x > 0.0 && abs(n.y) < 0.5) {
      float along = abs(n.x) > 0.5 ? vP.z : vP.x;
      vec2 q = vec2(along * 4.0, vP.y * 3.4), cell = floor(q), f = fract(q);
      float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.78);
      float r = h1(vec3(cell + 71.0, floor(dot(n, vec3(3.0, 0.0, 7.0))) + 11.0));
      c = mix(c, uWin * (0.6 + 0.5 * fract(r * 17.0)), win * step(r, vOpt.x));
    }
    c = mix(c, vCol, vOpt.y);
    c = mix(c, uSky, smoothstep(uR * 0.55, uR, length(vP.xz)));     // the ground fades into the sky
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

/* ---------- a builder: static pieces, plus pieces that move ---------- */
class Kit {
  constructor() { this.items = { box: [], cyl: [], cone: [] }; this.moves = []; }
  // x, z = centre; y = underside; o: { lit, glow, ry }
  add(kind, x, y, z, w, h, d, col, o = {}) {
    const it = { x, y, z, w, h, d, col, lit: 0, glow: 0, ry: 0, ...o };
    this.items[kind].push(it);
    return it;
  }
  box(...a) { return this.add('box', ...a); }
  cyl(x, y, z, r, h, col, o) { return this.add('cyl', x, y, z, r * 2, h, r * 2, col, o); }
  cone(x, y, z, r, h, col, o) { return this.add('cone', x, y, z, r * 2, h, r * 2, col, o); }
  tree(x, z, s = 1, col = 0x35513f) { this.cone(x, 0, z, 0.26 * s, 0.85 * s, col); }
  move(fn) { this.moves.push(fn); }
}

/* ---------- the six worlds ---------- */
const WORLDS = {
  estate: {
    sky: 0x16213a, ground: 0x111827, sun: [0xffa878, 0.95], amb: 0x7488b4, win: C.warm, r: 17, cam: [0.7, 0.52, 21], look: 2.0,
    make(k) {
      const r = rand(11);
      for (let x = -13; x <= 13; x += 1.7) for (let z = -13; z <= 13; z += 1.7) {
        if (Math.abs(x) < 5 && Math.abs(z) < 4.6) continue;
        if (Math.abs(z - 6.2) < 1.1 || Math.abs(x + 6.4) < 0.9) continue;
        if (r() < 0.16) { k.tree(x, z, 1 + r()); continue; }
        k.box(x, 0, z, 1.15, 0.5 + r() * r() * 2.4, 1.15, r() < 0.5 ? C.slab : 0x343c4a, { lit: 0.3 });
      }
      k.box(0, 0, -0.6, 8.4, 0.7, 5.4, 0x4a4f5b, { lit: 0.5 });                        // podium
      for (const [x, z, h] of [[-2.7, -1.4, 7.4], [0.1, -1.9, 9.2], [2.8, -1.2, 6.6]]) {
        k.box(x, 0.7, z, 1.7, h, 1.7, 0x596273, { lit: 0.62 });
        k.box(x, 0.7 + h, z, 1.76, 0.2, 1.76, C.ember, { glow: 1 });
      }
      k.box(0.4, 0.7, 1.0, 3.4, 0.05, 1.0, 0x59b7d8, { glow: 0.85 });                  // pool deck
      for (let i = -3; i <= 3; i++) k.tree(i * 1.2, 2.9, 0.9);
      k.box(0, 0, 6.2, 34, 0.03, 1.5, 0x232a36); k.box(-6.4, 0, 0, 1.3, 0.03, 34, 0x232a36);
      traffic(k, 12, (u, d) => [(u - 0.5) * 32, 6.2 + d * 0.36, 0]);
    },
  },
  ad: {
    sky: 0x4b2418, ground: 0x5a2c1c, sun: [0xffa060, 1.25], amb: 0x9a6a5c, win: C.warm, r: 16, cam: [0.4, 0.42, 15], look: 1.0,
    make(k) {
      const path = (u) => { const a = u * Math.PI * 2; return [Math.cos(a) * 6.4 + Math.sin(a * 2) * 1.6, Math.sin(a) * 4.6 + Math.cos(a * 3) * 0.7]; };
      const pts = Array.from({ length: 150 }, (_, i) => path(i / 150));
      for (let x = -15; x <= 15; x += 0.8) for (let z = -15; z <= 15; z += 0.8) {     // terraced hills
        const near = Math.min(...pts.map(([a, b]) => Math.hypot(a - x, b - z)));
        if (near < 1.05) continue;
        const h = (0.5 + 0.5 * Math.sin(x * 0.55 + 1) * Math.cos(z * 0.5)) * 2.6 + 0.4 * Math.sin(x * 1.7 + z);
        const top = Math.max(0.08, Math.round(h * clamp((near - 1) / 3) * 4) / 4);
        k.box(x, 0, z, 0.8, top, 0.8, top > 1.4 ? 0xb5623c : top > 0.6 ? 0x95492c : 0x7a3a25);
      }
      pts.forEach(([x, z], i) => {
        const [a, b] = pts[(i + 1) % 150], ry = Math.atan2(a - x, b - z);
        k.box(x, 0, z, 1.25, 0.06, 0.42, 0x1f1a1c, { ry });
        if (i % 4 < 2) k.box(x, 0.06, z, 0.05, 0.015, 0.3, C.bone, { ry, glow: 0.7 });
      });
      const car = [k.box(0, 0, 0, 0.5, 0.2, 1.05, C.bone), k.box(0, 0, 0, 0.42, 0.18, 0.52, 0x15181f), k.box(0, 0, 0, 0.46, 0.06, 0.05, C.white, { glow: 1 }), k.box(0, 0, 0, 0.46, 0.06, 0.05, C.red, { glow: 1 })];
      const hull = [k.box(0, 0, 0, 0.3, 0.1, 0.4, C.bone, { glow: 0.5 }), ...Array.from({ length: 4 }, () => k.cyl(0, 0, 0, 0.17, 0.02, C.bone, { glow: 0.4 }))];
      k.move((t) => {
        const u = (t * 0.035) % 1, [x, z] = path(u), [a, b] = path(u + 0.004), ry = Math.atan2(a - x, b - z), s = Math.sin(ry), c = Math.cos(ry);
        const at = (it, y, f) => Object.assign(it, { x: x + s * f, y, z: z + c * f, ry });
        at(car[0], 0.1, 0); at(car[1], 0.3, -0.06); at(car[2], 0.18, 0.53); at(car[3], 0.18, -0.53);
        const [p, q] = path(u - 0.045 + 1), y = 2.5 + Math.sin(t * 1.4) * 0.08;       // the drone, chasing it
        Object.assign(hull[0], { x: p, y, z: q, ry });
        for (let i = 0; i < 4; i++) Object.assign(hull[i + 1], { x: p + (i & 1 ? 0.3 : -0.3), y: y + 0.09, z: q + (i & 2 ? 0.3 : -0.3) });
        k.focus = [x * 0.55, z * 0.55];
      });
    },
  },
  logistics: {
    sky: 0x23394a, ground: 0x24333f, sun: [0xffd9ac, 0.9], amb: 0x8aa6bd, win: C.white, r: 17, cam: [0.85, 0.6, 20], look: 0.6,
    make(k) {
      const r = rand(5), cols = [C.ember, C.blue, C.bone, C.indigo, 0xb8482a, 0x5d7690];
      for (const z of [-7.4, -3.4]) {                                                  // warehouses with dock doors
        k.box(-4.4, 0, z, 9, 1.5, 2.9, 0xaeb4b8); k.box(-4.4, 1.5, z, 9.1, 0.08, 3.0, 0xd3d3cd);
        for (let i = 0; i < 8; i++) { k.box(-8.2 + i * 1.1, 0.1, z + 1.47, 0.62, 0.8, 0.05, i % 3 ? 0x2b3947 : C.warm, { glow: i % 3 ? 0 : 1 }); k.box(-8.2 + i * 1.1, 1.58, z, 0.3, 0.05, 2.2, 0x7f97a8); }
      }
      for (let bx = 0; bx < 3; bx++) for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {   // container stacks
        const n = 1 + Math.floor(r() * 4);
        for (let y = 0; y < n; y++) k.box(2.5 + bx * 3.1, y * 0.56, -8 + i * 0.75 + j * 5.2, 2.5, 0.52, 0.62, cols[Math.floor(r() * 6)]);
      }
      for (let i = 0; i < 9; i++) for (let y = 0; y < 1 + (i * 7) % 3; y++) k.box(-8 + i * 0.8, y * 0.56, 6.6, 0.62, 0.52, 2.4, cols[(i * 5 + y) % 6]);
      const legs = [];                                                                 // the gantry crane, travelling
      for (const x of [0.9, 11.2]) for (const z of [-0.8, 0.8]) legs.push([k.box(0, 0, 0, 0.2, 4, 0.2, C.ember), x, 0, z]);
      legs.push([k.box(0, 0, 0, 11.4, 0.34, 0.5, C.ember), 6, 4, 0]);
      const trolley = k.box(0, 0, 0, 0.8, 0.3, 0.8, C.bone), cable = k.box(0, 0, 0, 0.05, 1.6, 0.05, C.bone), load = k.box(0, 0, 0, 2.4, 0.52, 0.62, C.blue);
      k.move((t) => {
        const z = -4 + Math.sin(t * 0.16) * 4, x = 6 + Math.sin(t * 0.42) * 3.6;
        for (const [m, lx, ly, lz] of legs) Object.assign(m, { x: lx, y: ly, z: z + lz });
        Object.assign(trolley, { x, y: 3.72, z }); Object.assign(cable, { x, y: 2.9, z }); Object.assign(load, { x, y: 2.55, z });
      });
      k.box(0, 0, 3.4, 34, 0.03, 2.3, 0x1b252e);
      for (let i = 0; i < 7; i++) {                                                    // trucks
        const cab = k.box(0, 0, 0, 0.5, 0.55, 0.5, C.bone), body = k.box(0, 0, 0, 1.7, 0.62, 0.5, cols[i % 6]), dir = i % 2 ? 1 : -1;
        k.move((t) => { const x = ((((i * 4.7 + t * dir * 0.9) % 32) + 32) % 32) - 16, z = 3.4 + dir * 0.5; Object.assign(cab, { x: x + dir * 1.15, y: 0.08, z }); Object.assign(body, { x, y: 0.08, z }); });
      }
    },
  },
  industry: {
    sky: 0x1c1714, ground: 0x1d1a19, sun: [0xff9050, 0.95], amb: 0x75686a, win: 0xffa050, r: 16, cam: [0.55, 0.42, 20], look: 2.0,
    make(k) {
      const r = rand(23);
      k.box(-3.6, 0, 1.4, 7, 1.9, 4, 0x4c4848, { lit: 0.4 });
      for (let i = 0; i < 7; i++) { k.box(-6.6 + i, 1.9, 1.4, 0.55, 0.5, 4, 0x6d625c); k.box(-6.28 + i, 2.0, 1.4, 0.06, 0.34, 3.8, C.warm, { glow: 1 }); }
      for (const [x, z, h] of [[-5.4, -3.4, 7.6], [-3.4, -3.8, 8.8], [-1.4, -3.4, 7]]) {  // stacks, banded, with steam
        k.cyl(x, 0, z, 0.42, h, 0x8d857c); k.cyl(x, h - 1.1, z, 0.44, 0.4, C.ember, { glow: 0.5 }); k.cyl(x, h, z, 0.1, 0.12, C.red, { glow: 1 });
        for (let i = 0; i < 6; i++) {
          const p = k.cyl(x, h, z, 0.3, 0.3, 0x8b7e78, { glow: 0.55 });
          k.move((t) => { const u = (t * 0.09 + i / 6 + x) % 1, v = u < 0 ? u + 1 : u, s = 0.35 + Math.sin(Math.PI * v) * 0.95; Object.assign(p, { x: x + v * 2.6, y: h + 0.2 + v * 2.6, z: z - v * 0.8, w: s, h: s * 0.7, d: s }); });
        }
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {                       // tank farm
        k.cyl(3 + i * 2.3, 0, -4 + j * 2.4, 0.95, 1.7, 0xa39b91); k.cyl(3 + i * 2.3, 1.7, -4 + j * 2.4, 0.8, 0.12, 0xc7beb2);
      }
      for (const y of [0.9, 1.25]) { k.box(1.2, y, -1.2, 11, 0.13, 0.13, C.ember); k.box(6.6, y, 0.8, 0.13, 0.13, 4, C.ember); }
      k.box(3.6, 0, 2.8, 3, 3.4, 2.2, 0x37383d, { lit: 0.2 }); k.box(6.6, 0, 3.4, 1.8, 5, 1.8, 0x45464c, { lit: 0.28 });
      for (let i = 0; i < 5; i++) k.box(6.6, 0.9 + i, 3.4, 2.1, 0.07, 2.1, 0x8d857c);  // process tower decks
      for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = 9.5 + r() * 6; k.box(Math.cos(a) * d, 0, Math.sin(a) * d, 0.8 + r() * 1.6, 0.4 + r(), 0.8 + r() * 1.6, 0x35322f, { lit: 0.22 }); }
      k.box(0, 0, 6.4, 34, 0.03, 1.3, 0x121010);
      traffic(k, 8, (u, d) => [(u - 0.5) * 32, 6.4 + d * 0.3, 0]);
    },
  },
  corporate: {
    sky: 0xe6e0d5, ground: 0xd8d5c4, sun: [0xfff2dc, 0.72], amb: 0xa9b0ba, win: 0x44617f, r: 17, cam: [0.75, 0.58, 20], look: 0.9,
    make(k) {
      const r = rand(31), glass = { lit: 0.93 }, wall = 0xf4f0e8;
      for (let i = 0; i < 20; i++) {                                                   // the ring building
        const a = (i / 20) * Math.PI * 2 + 0.16; if (i === 3 || i === 4) continue;
        k.box(Math.cos(a) * 4.4, 0, Math.sin(a) * 4.4, 1.3, 1.9, 1.5, wall, { lit: 0.93, ry: -a });
        k.box(Math.cos(a) * 4.4, 1.9, Math.sin(a) * 4.4, 1.7, 0.1, 1.62, 0xffffff, { ry: -a });
      }
      k.cyl(0, 0, 0, 3.2, 0.05, 0x8fae83); k.cyl(0, 0.05, 0, 1.0, 0.05, 0x8cc3d8, { glow: 0.5 });
      for (let i = 0; i < 12; i++) k.tree(Math.cos(i * 0.52) * 2.2, Math.sin(i * 0.52) * 2.2, 1, 0x5f8a62);
      k.box(-8, 0, -4, 2.6, 5.2, 2.6, wall, glass); k.box(-8, 5.2, -4, 2.7, 0.14, 2.7, C.ember, { glow: 0.8 });
      k.box(7.8, 0, -4.4, 4.4, 2.8, 2.4, wall, glass); k.box(8, 0, 3.4, 2.4, 3.6, 3.6, wall, glass);
      k.box(-7.8, 0, 3.6, 3.8, 0.04, 3.8, 0xb9b8b0);                                   // parking
      for (let i = 0; i < 18; i++) if (r() < 0.8) k.box(-9.2 + (i % 6) * 0.56, 0.04, 2.4 + Math.floor(i / 6) * 1.2, 0.28, 0.2, 0.56, [C.ember, 0x39414d, 0xffffff, C.blue][Math.floor(r() * 4)]);
      for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = 10.6 + r() * 5; k.tree(Math.cos(a) * d, Math.sin(a) * d, 1 + r(), 0x74987a); }
      k.box(0, 0, 7.6, 34, 0.03, 1.2, 0xa9a89f);
      for (let i = 0; i < 6; i++) { const c = k.box(0, 0, 0, 0.62, 0.22, 0.3, [C.ember, 0x39414d, 0xffffff][i % 3]); const d = i % 2 ? 1 : -1; k.move((t) => Object.assign(c, { x: ((((i * 5.3 + t * d * 1.1) % 32) + 32) % 32) - 16, y: 0.04, z: 7.6 + d * 0.3 })); }
    },
  },
  future: {
    sky: 0x1c1a4a, ground: 0x15143a, sun: [0xc58cff, 0.75], amb: 0x7078c8, win: 0xa9d4ff, r: 27, cam: [0.32, 0.27, 27], look: 3.6, spin: 0.35,
    make(k) {
      const r = rand(77);
      for (let x = -25; x <= 25; x += 2.1) for (let z = -17; z <= 13; z += 2.1) {
        if (Math.abs(z - 3.2) < 1.3 || r() < 0.12) continue;
        const near = Math.exp(-(x * x) / 150 - ((z + 5) ** 2) / 60), h = 0.8 + r() * 1.6 + near * (3 + r() * 6.5), w = 1.1 + r() * 0.5;
        const front = z > 4 ? 0.3 : 1;
        k.box(x, 0, z, w, h * front, w, r() < 0.3 ? 0x4a3d8c : 0x343a78, { lit: 0.42 });
        if (near > 0.35 && front === 1) { k.box(x, h, z, w * 0.62, h * 0.4, w * 0.62, 0x5a4fa8, { lit: 0.5 }); k.box(x, h * 1.4, z, 0.07, 1.3, 0.07, C.bone, { glow: 0.8 }); }
      }
      for (const [x, z, h] of [[-5.5, -3, 12.5], [0.6, -5.2, 16], [6.6, -2.6, 11]]) {  // the spires
        k.cyl(x, 0, z, 1.15, h * 0.5, 0x6d63c4); k.cyl(x, h * 0.5, z, 0.8, h * 0.3, 0x8579dd); k.cone(x, h * 0.8, z, 0.62, h * 0.32, 0xb7abff);
        for (const f of [0.22, 0.5, 0.8]) k.cyl(x, h * f, z, 1.6 - f * 0.7, 0.1, f === 0.5 ? C.ember : 0x9fd2ff, { glow: 1 });
      }
      k.box(-2.4, 6.1, -4.1, 6.4, 0.24, 0.5, C.bone, { ry: 0.34, glow: 0.4 }); k.box(3.6, 5.4, -3.9, 6.4, 0.24, 0.5, C.bone, { ry: -0.41, glow: 0.4 });
      k.box(0, 1.7, 3.2, 60, 0.14, 0.5, 0x8d86d8); k.box(0, 1.84, 3.2, 60, 0.03, 0.08, 0x9fd2ff, { glow: 1 });
      for (let x = -24; x <= 24; x += 4) k.box(x, 0, 3.2, 0.2, 1.7, 0.2, 0x5a56a0);
      for (let i = 0; i < 5; i++) { const c = k.box(0, 0, 0, 1.7, 0.5, 0.42, C.bone, { glow: 0.55 }), w = k.box(0, 0, 0, 1.5, 0.16, 0.46, C.ember, { glow: 1 }); k.move((t) => { const x = ((t * 3.4 + i * 1.8) % 54) - 27; Object.assign(c, { x, y: 1.88, z: 3.2 }); Object.assign(w, { x, y: 2.08, z: 3.2 }); }); }
      for (let i = 0; i < 42; i++) {                                                   // sky lanes
        const c = k.box(0, 0, 0, 0.34, 0.09, 0.14, i % 3 ? 0x9fd2ff : C.ember, { glow: 1 }), lane = i % 3, dir = lane % 2 ? 1 : -1, o = r() * 50, v = 1.6 + r() * 1.2;
        k.move((t) => Object.assign(c, { x: ((((o + t * v * dir) % 50) + 50) % 50) - 25, y: 5 + lane * 2.6 + Math.sin(o) * 0.35, z: 0.6 - lane * 3.4 + Math.cos(o) * 0.4 }));
      }
    },
  },
};
function traffic(k, n, place) {
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1, c = k.box(0, 0, 0, 0.46, 0.1, 0.16, dir > 0 ? C.white : C.red, { glow: 1 });
    k.move((t) => { const u = ((((i / n) * 1.37 + t * dir * 0.035) % 1) + 1) % 1, [x, z] = place(u, dir); Object.assign(c, { x, y: 0.05, z }); });
  }
}

/* ---------- a world as a scene (shared with js/flight.js) ---------- */
const geos = { box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20).translate(0, 0.5, 0), cone: new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0) };
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
const setAt = (mesh, i, it) => mesh.setMatrixAt(i, m4.compose(p.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.ry), s.set(it.w, it.h, it.d)));
export function buildWorld(key, { reduce = false, n = 0 } = {}) {
  const spec = WORLDS[key], kit = new Kit();
  kit.box(0, -0.4, 0, spec.r * 2.6, 0.4, spec.r * 2.6, spec.ground);
  spec.make(kit);
  kit.moves.forEach((f) => f(n * 7));
  const lin = (c) => new THREE.Color(c);
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: {
    uRise: { value: reduce ? 1 : 0 }, uSky: { value: lin(spec.sky) }, uSun: { value: lin(spec.sun[0]).multiplyScalar(spec.sun[1]) }, uAmb: { value: lin(spec.amb).multiplyScalar(1.5) },
    uDir: { value: new THREE.Vector3(0.55, 0.62, 0.56).normalize() }, uWin: { value: lin(spec.win) }, uR: { value: spec.r },
  } });
  const scene = new THREE.Scene(), meshes = [];
  for (const kind in kit.items) {
    const items = kit.items[kind]; if (!items.length) continue;
    const g = geos[kind].clone(), col = new Float32Array(items.length * 3), opt = new Float32Array(items.length * 3), c = new THREE.Color();
    items.forEach((it, i) => { c.set(it.col).toArray(col, i * 3); opt.set([it.lit, it.glow, clamp(Math.hypot(it.x, it.z) / spec.r)], i * 3); });
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3)); g.setAttribute('aOpt', new THREE.InstancedBufferAttribute(opt, 3));
    const mesh = new THREE.InstancedMesh(g, mat, items.length); mesh.frustumCulled = false;
    items.forEach((it, i) => setAt(mesh, i, it));
    scene.add(mesh); meshes.push([mesh, items]);
  }
  // what actually moves: compare two moments once, then only those matrices are rewritten
  const snap = () => meshes.map(([, items]) => items.map((it) => `${it.x},${it.y},${it.z}`));
  const a = snap(); kit.moves.forEach((f) => f(n * 7 + 1.3)); const b = snap();
  const live = meshes.map(([mesh, items], k) => [mesh, items, items.map((_, i) => i).filter((i) => a[k][i] !== b[k][i])]);
  const write = () => { for (const [mesh, items, ids] of live) { if (!ids.length) continue; for (const i of ids) setAt(mesh, i, items[i]); mesh.instanceMatrix.needsUpdate = true; } };
  return { key, spec, kit, mat, scene, write, dv: 0, cam: new THREE.PerspectiveCamera(30, 1, 0.5, 120), sky: new THREE.Color(spec.sky), near: 0, rise: reduce ? 1 : 0, t: n * 7, fx: 0, fz: 0 };
  }

/* ---------- the renderer: one canvas, one window per tile ---------- */
export function createWorlds(canvas, tiles, { reduce = false, small = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  const list = tiles.map((tile, n) => ({ tile, ...buildWorld(tile.dataset.world, { reduce, n }) }));

  const touch = matchMedia('(hover: none)').matches;
  let hot = null, diving = null;
  for (const w of list) {
    w.tile.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') hot = w; });
    w.tile.addEventListener('pointerleave', () => { if (hot === w) hot = null; });
    w.tile.addEventListener('focus', () => { hot = w; }); w.tile.addEventListener('blur', () => { if (hot === w) hot = null; });
  }
  let W = 0, H = 0, still = false, acc = 0;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; still = false;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.25 : 1.5));
    renderer.setSize(W, H, false);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  function update(dt) {
    acc += dt;
    if (still || acc < 1 / 40) return;
    const step = acc; acc = 0;
    const base = canvas.getBoundingClientRect(), vh = innerHeight;
    if (!reduce && (base.bottom < 0 || base.top > vh)) return;
    if (touch) { hot = null; let d = vh * 0.3; for (const w of list) { const r = w.tile.getBoundingClientRect(), k = Math.abs((r.top + r.bottom) / 2 - vh / 2); if (k < d) { d = k; hot = w; } } }
    renderer.setScissorTest(false); renderer.setClearColor(0, 0); renderer.clear();
    renderer.setScissorTest(true);
    for (const w of list) {
      const r = w.tile.getBoundingClientRect();
      if (!reduce && (r.bottom < 0 || r.top > vh)) continue;
      w.tile.classList.toggle('hot', hot === w);
      if (!reduce) {
        w.t += step;
        w.near += ((hot === w ? 1 : 0) - w.near) * (1 - Math.exp(-step * 3));
        if (r.top < vh * 0.82) w.rise = Math.min(1, w.rise + step / 1.7);
        w.kit.moves.forEach((f) => f(w.t));
        w.write();
        w.dv += ((diving === w.key ? 1 : 0) - w.dv) * (1 - Math.exp(-step * 3.4));
      }
      w.mat.uniforms.uRise.value = w.rise;
      const [az, el, dist] = w.spec.cam, asp = r.width / r.height, a = az + Math.sin(w.t * 0.09) * 0.55 * (w.spec.spin || 1) + w.near * 0.12;
      const d = dist * (asp < 1.1 ? 1.12 : 1) * (1 - 0.22 * w.near) * (1 - 0.62 * w.dv), e = el - 0.07 * w.near - 0.12 * w.dv;
      const [fx, fz] = w.kit.focus || [0, 0]; w.fx += (fx - w.fx) * 0.05; w.fz += (fz - w.fz) * 0.05;
      w.cam.aspect = asp; w.cam.updateProjectionMatrix();
      w.cam.position.set(w.fx + Math.sin(a) * Math.cos(e) * d, w.spec.look + Math.sin(e) * d, w.fz + Math.cos(a) * Math.cos(e) * d);
      w.cam.lookAt(w.fx, w.spec.look - d * 0.035, w.fz);
      const x = r.left - base.left, y = H - (r.bottom - base.top);
      renderer.setViewport(x, y, r.width, r.height); renderer.setScissor(x, y, r.width, r.height);
      renderer.setClearColor(w.sky, 1); renderer.clear();
      renderer.render(w.scene, w.cam);
    }
    if (reduce) still = true;
  }
  return { update, dive(key) { diving = key; } };
}
