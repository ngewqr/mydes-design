// Props and food for the pancakes, built from simple shapes. A pancake is made of six wedges
// (sectors of a lathe, with flat cut faces) so the stack can be cut and eaten wedge by wedge.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C, mat } from './models.js';

export const P = {
  milk: 0xF7F2E6,
  batter: 0xF0D9A2,
  raw: 0xF4E2B4,
  golden: 0xB5783E,
  goldenLight: 0xCB9A5E,
  crumb: 0xF3DCA4,
  flour: 0xFBF8F1,
  yolk: 0xF3AE2A,
  syrup: 0xA35E1C,
  butter: 0xF8E08A,
  pan: 0x2F2B29,
  panIn: 0x3B3633,
  handle: 0x7A5434,
  silver: 0xD5D8DC,
  blueberry: 0x3A3D74,
  strawberry: 0xD9343A,
  leaf: 0x5E9440
};

// Pancake size, in the stack's own units.
export const R = 0.56, H = 0.145;
export const S = Math.PI / 3;

function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

const lathe = (pts, segs = 56, start = 0, len = Math.PI * 2) =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs, start, len);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- Pancake ----------
const BOT = [[0, 0], [R - 0.07, 0], [R - 0.02, 0.022], [R, 0.07]];
const TOP = [[R, 0.07], [R - 0.015, 0.112], [R - 0.075, 0.14], [0, H]];
let geos = null;
function pancakeGeos() {
  if (geos) return geos;
  const shape = new THREE.Shape([...BOT, ...TOP.slice(1)].map(([x, y]) => new THREE.Vector2(x, y)));
  geos = { face: new THREE.ShapeGeometry(shape), bot: [], top: [] };
  for (let w = 0; w < 6; w++) {
    geos.bot.push(lathe(BOT, 10, w * S, S));
    geos.top.push(lathe(TOP, 10, w * S, S));
  }
  return geos;
}

// A pancake: g sits at its base; body spins for the flip; inner holds the wedges and bubbles.
// Each mesh is tagged with its role, so materials can be put back after the heat clones them.
export function pancake() {
  const G = pancakeGeos();
  const mats = {
    bot: mat(P.raw, { roughness: 0.4 }),
    top: mat(P.raw, { roughness: 0.3 }),
    crumb: mat(P.crumb, { roughness: 0.9, side: THREE.DoubleSide, emissive: 0x4A3416 })
  };
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = H / 2;
  const inner = new THREE.Group();
  inner.position.y = -H / 2;
  g.add(body);
  body.add(inner);
  for (let w = 0; w < 6; w++) {
    const phiC = (w + 0.5) * S;
    const bot = new THREE.Mesh(G.bot[w], mats.bot), top = new THREE.Mesh(G.top[w], mats.top);
    bot.userData.role = 'bot';
    top.userData.role = 'top';
    const parts = [bot, top];
    for (const phi of [w * S, (w + 1) * S]) {
      const f = new THREE.Mesh(G.face, mats.crumb);
      f.rotation.y = phi - Math.PI / 2;
      // Kept a hair inside the skin so it never shows through the top as a seam.
      f.scale.set(0.985, 0.94, 1);
      f.position.y = H * 0.03;
      // Hidden until a neighbouring wedge is eaten and this side is on show.
      f.userData.face = true;
      f.userData.role = 'crumb';
      f.visible = false;
      parts.push(f);
    }
    for (const m of parts) { m.userData.phiC = phiC; inner.add(m); }
  }
  // Little holes that open on top while it cooks: the sign it is ready to flip.
  const bubbles = new THREE.Group();
  const bGeo = new THREE.CircleGeometry(1, 14);
  const bMat = mat(0xD6B576, { roughness: 0.8 });
  for (let i = 0; i < 16; i++) {
    const b = new THREE.Mesh(bGeo, bMat);
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.42;
    b.position.set(Math.cos(a) * r, H + 0.002, Math.sin(a) * r);
    b.rotation.x = -Math.PI / 2;
    b.userData.size = 0.016 + Math.random() * 0.022;
    b.userData.at = 0.28 + (i / 16) * 0.3;
    b.userData.role = 'skip';
    b.scale.setScalar(0.001);
    bubbles.add(b);
  }
  inner.add(bubbles);
  // A wet, pale middle on the first side, for a pancake poured too thick to cook through.
  const raw = new THREE.Group();
  const rawMat = mat(P.raw, { roughness: 0.15, emissive: 0x2A2010, side: THREE.DoubleSide });
  for (let w = 0; w < 6; w++) {
    const th = w * S;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.26, 6, th, S), rawMat);
    m.rotation.x = Math.PI / 2;
    m.position.y = -0.003;
    const tc = th + S / 2;
    m.userData.phiC = ((Math.atan2(Math.cos(tc), Math.sin(tc)) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    m.userData.role = 'skip';
    m.visible = false;
    raw.add(m);
  }
  inner.add(raw);
  // Mix-ins (berries, chocolate chips) and flour lumps sit in the batter, poking out of both faces.
  const bits = new THREE.Group();
  inner.add(bits);
  g.userData = { body, inner, bubbles, raw, bits, mats, cook: 0, cook2: 0, burn1: 0, burn2: 0, fill: 0 };
  shade(g);
  inner.traverse((o) => { if (o.userData.face || o.parent === bubbles) o.castShadow = false; });
  return g;
}

// Shows the wet middle (kept per piece, so it rides along when the stack is cut).
export function showRaw(pk) { for (const m of pk.userData.raw.children) m.visible = true; }

// Puts the pancake's own materials back on every mesh (the heat clones them once cooked).
export function relink(pk) {
  const u = pk.userData;
  pk.traverse((o) => { const r = o.userData.role; if (o.isMesh && u.mats[r] && o.material !== u.mats[r]) o.material = u.mats[r]; });
}

const BIT = {
  berry: { color: 0x3A3D74, r: 0.042, rough: 0.4 },
  choc: { color: 0x4A2A18, r: 0.032, rough: 0.5 },
  lump: { color: 0xF3E3BC, r: 0.03, rough: 0.95 }
};
const bitGeo = new THREE.SphereGeometry(1, 10, 8);
// Scatters n bits of a kind through the pancake.
export function addBits(pk, kind, n) {
  const b = BIT[kind], m = mat(b.color, { roughness: b.rough });
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 0.12);
    for (const y of [0.004, H - 0.004]) {
      const s = new THREE.Mesh(bitGeo, m);
      const sz = b.r * (0.7 + Math.random() * 0.6);
      s.scale.set(sz, sz * 0.55, sz);
      s.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      s.userData.role = 'skip';
      s.userData.phiC = ((Math.atan2(s.position.x, s.position.z) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      pk.userData.bits.add(s);
    }
  }
}

// Breaks a pancake into ragged pieces: a flip before it had set.
export function tear(pk) {
  const u = pk.userData;
  u.torn = true;
  for (const o of u.inner.children) {
    if (o.userData.phiC == null || o === u.bits) continue;
    const w = Math.floor(o.userData.phiC / S);
    const off = [0.05, 0.015, 0.06, 0.02, 0.045, 0.01][w];
    o.position.x = Math.sin(o.userData.phiC) * off;
    o.position.z = Math.cos(o.userData.phiC) * off;
    o.rotation.y = [0.06, -0.04, 0.03, -0.07, 0.05, -0.02][w];
    if (o.userData.face) o.visible = true;
  }
}

const tmp = new THREE.Color();
const BURNT = new THREE.Color(0x2A160B);
// Colours for how far each side has cooked, and how far past it each side has gone.
export function cookPancake(pk) {
  const u = pk.userData;
  const c = Math.min(1, u.cook), c2 = Math.min(1, u.cook2);
  u.mats.bot.color.copy(tmp.setHex(P.raw)).lerp(new THREE.Color(P.golden), c).lerp(BURNT, u.burn1 * 0.9);
  u.mats.top.color.copy(tmp.setHex(P.raw)).lerp(new THREE.Color(P.goldenLight), c2).lerp(BURNT, u.burn2 * 0.9);
  // Just before it is ruined, the smoke and heat char the edges on show too.
  const ch = u.char || 0;
  if (ch) { u.mats.bot.color.lerp(BURNT, ch); u.mats.top.color.lerp(BURNT, ch); }
  u.mats.top.roughness = 0.3 + 0.35 * Math.max(c, c2);
  for (const b of u.bubbles.children) {
    const s = THREE.MathUtils.clamp((c - b.userData.at) / 0.08, 0, 1);
    b.scale.setScalar(Math.max(0.001, s * b.userData.size));
  }
}

export function finishPancake(pk) {
  const u = pk.userData;
  u.cook = u.cook2 = 1;
  u.fill = 1;
  u.flipped = true;
  cookPancake(pk);
  u.bubbles.visible = false;
  u.body.rotation.x = -Math.PI;
}

// ---------- Mixing ----------
// A swirl for the milk, so stirring shows.
const swirl = () => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(205,170,105,0.35)';
  g.lineWidth = 5;
  g.beginPath();
  for (let a = 0; a < Math.PI * 9; a += 0.05) {
    const r = 6 + a * 4.3;
    g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
  }
  g.stroke();
});

// Bowl radius on the inside at height y (for M.bowl(1.1)).
export function innerR(y) {
  if (y < 0.34) return 0.45 + ((y - 0.12) / 0.22) * 0.408;
  return 0.858 + ((y - 0.34) / 0.3) * 0.187;
}

// What goes in the bowl: milk, a heap of flour, yolks and mix-ins, which stir together into batter.
// Each starts hidden; the cook adds them.
export function batterMix() {
  const g = new THREE.Group();
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat(P.milk, { map: swirl(), roughness: 0.25 }));
  pool.rotation.x = -Math.PI / 2;
  pool.visible = false;
  const flour = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 12), mat(P.flour, { roughness: 0.95 }));
  flour.scale.setScalar(0.001);
  flour.position.set(-0.15, 0.3, 0.1);
  const yolks = [];
  for (let i = 0; i < 6; i++) {
    const y = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 12), mat(P.yolk, { roughness: 0.25 }));
    const a = -0.6 + i * 1.05;
    y.position.set(0.12 + Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
    y.userData.home = y.position.clone();
    y.scale.setScalar(0.001);
    y.visible = false;
    yolks.push(y);
  }
  const lumps = new THREE.Group();
  const lg = new THREE.IcosahedronGeometry(0.06, 0);
  const lm = mat(P.flour, { roughness: 0.95 });
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(lg, lm);
    const a = Math.random() * Math.PI * 2, r = 0.15 + Math.sqrt(Math.random()) * 0.6;
    m.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.userData.s = 0.6 + Math.random() * 0.8;
    m.scale.setScalar(0.001);
    lumps.add(m);
  }
  // Berries and chocolate chips floating in the batter.
  const mixins = new THREE.Group();
  g.add(pool, flour, ...yolks, lumps, mixins);
  g.userData = { pool, flour, yolks, lumps, mixins };
  return shade(g);
}

// One mix-in in the bowl, at a random spot in the batter.
export function mixin(kind) {
  const b = BIT[kind];
  const m = new THREE.Mesh(bitGeo, mat(b.color, { roughness: b.rough }));
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.6;
  m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  m.scale.setScalar(b.r * 1.6);
  m.castShadow = true;
  return m;
}

export function whisk() {
  const g = new THREE.Group();
  const wire = mat(P.silver, { roughness: 0.3, metalness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 40), wire);
    loop.scale.set(0.17, 0.42, 1);
    loop.rotation.y = (i / 5) * Math.PI;
    loop.position.y = 0.42;
    g.add(loop);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.16, 16), wire);
  neck.position.y = 0.86;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.62, 16), mat(C.red, { roughness: 0.4 }));
  handle.position.y = 1.24;
  const end = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 8), mat(C.red, { roughness: 0.4 }));
  end.position.y = 1.55;
  g.add(neck, handle, end);
  return shade(g);
}

// ---------- Pan ----------
export function pan() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0], [1.34, 0], [1.46, 0.04], [1.54, 0.22], [1.5, 0.24], [1.42, 0.09], [1.3, 0.06], [0, 0.06]], 72),
    mat(P.pan, { roughness: 0.42, metalness: 0.35 }));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.31, 72), mat(P.panIn, { roughness: 0.55, metalness: 0.25 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.061;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.4, 12), mat(P.pan, { roughness: 0.4, metalness: 0.35 }));
  neck.rotation.z = Math.PI / 2 - 0.12;
  neck.position.set(-1.68, 0.2, 0);
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.9, 6, 14), mat(P.handle, { roughness: 0.55 }));
  handle.rotation.z = Math.PI / 2 - 0.12;
  handle.position.set(-2.35, 0.28, 0);
  g.add(body, floor, neck, handle);
  return shade(g);
}

// ---------- Toppings ----------
export function butter() {
  const m = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.11, 0.22, 3, 0.035), mat(P.butter, { roughness: 0.3 }));
  return shade(m);
}

export function jug() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(lathe([[0, 0], [0.25, 0], [0.27, 0.05], [0.27, 0.52], [0.21, 0.66], [0.1, 0.76], [0.085, 0.94], [0, 0.94]], 40),
    mat(P.syrup, { roughness: 0.12 }));
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.26, 40, 1, true), mat(0xffffff, {
    map: canvasTexture(256, 96, (c, w, h) => {
      c.fillStyle = '#F4E6C8'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#B5532A'; c.fillRect(0, 8, w, 6); c.fillRect(0, h - 14, w, 6);
      c.fillStyle = '#6B3412'; c.font = '600 34px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('Maple', w * 0.25, h / 2); c.fillText('Maple', w * 0.75, h / 2);
    }),
    roughness: 0.6
  }));
  label.position.y = 0.3;
  // A screw cap with ridges, so turning it shows.
  const cap = new THREE.Group();
  const cm = mat(C.red, { roughness: 0.4 });
  cap.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 24), cm));
  for (let i = 0; i < 8; i++) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.03), mat(0xF4E6C8, { roughness: 0.5 }));
    const a = (i / 8) * Math.PI * 2;
    r.position.set(Math.cos(a) * 0.098, 0, Math.sin(a) * 0.098);
    r.rotation.y = -a;
    cap.add(r);
  }
  cap.position.y = 0.97;
  g.add(glass, label, cap);
  g.userData.cap = cap;
  return shade(g);
}

export function blueberry() {
  const g = new THREE.Group();
  const m = mat(P.blueberry, { roughness: 0.45 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 12), m);
  b.scale.set(1, 0.9, 1);
  b.position.y = 0.066;
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.009, 6, 12), mat(0x24264A, { roughness: 0.6 }));
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 0.132;
  g.add(b, crown);
  return shade(g);
}

export function strawberry() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0], [0.04, 0.02], [0.075, 0.07], [0.088, 0.115], [0.065, 0.15], [0, 0.158]], 20), mat(P.strawberry, { roughness: 0.35 }));
  // Seeds as tiny pale dots.
  const seed = new THREE.SphereGeometry(0.007, 6, 4);
  const sm = mat(0xF2D27A, { roughness: 0.6 });
  for (let i = 0; i < 14; i++) {
    const y = 0.03 + (i % 5) * 0.025, a = i * 2.4;
    const r = y < 0.07 ? 0.04 + (y - 0.02) * 0.7 : 0.084;
    const s = new THREE.Mesh(seed, sm);
    s.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    body.add(s);
  }
  const lm = mat(P.leaf, { roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 6), lm);
    const a = (i / 5) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.04, 0.155, Math.sin(a) * 0.04);
    leaf.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3);
    leaf.scale.set(1, 1, 0.4);
    g.add(leaf);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.05, 6), lm);
  stem.position.y = 0.18;
  g.add(body, stem);
  // Lying on its side, so the point shows.
  const lie = new THREE.Group();
  g.rotation.z = Math.PI / 2 - 0.15;
  g.position.set(0.08, 0.075, 0);
  lie.add(g);
  return shade(lie);
}

export function berryBowl() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.2, 0], [0.24, 0.04], [0.42, 0.24], [0.45, 0.32], [0.42, 0.33], [0.38, 0.25], [0.22, 0.08], [0, 0.07]]),
    mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.014, 8, 48), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.325;
  g.add(body, rim);
  for (let i = 0; i < 9; i++) {
    const b = i % 3 ? blueberry() : strawberry();
    const a = i * 2.1, r = i ? 0.12 + (i % 3) * 0.06 : 0;
    b.position.set(Math.cos(a) * r, 0.14 + (i % 2) * 0.05, Math.sin(a) * r);
    b.rotation.set((i % 3) * 0.4, a, 0);
    g.add(b);
  }
  return shade(g);
}

// ---------- Table things ----------
const silver = () => mat(P.silver, { roughness: 0.28, metalness: 0.65 });

// Lies flat, tines toward -z.
export function fork() {
  const g = new THREE.Group();
  const m = silver();
  const handle = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.04, 0.78, 2, 0.018), m);
  handle.position.set(0, 0.03, 0.36);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.22), m);
  neck.position.set(0, 0.03, -0.12);
  const head = new THREE.Mesh(new RoundedBoxGeometry(0.21, 0.03, 0.13, 2, 0.012), m);
  head.position.set(0, 0.035, -0.27);
  g.add(handle, neck, head);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.26), m);
    t.position.set(-0.08 + i * 0.053, 0.04, -0.45);
    g.add(t);
  }
  return shade(g);
}

export function knife() {
  const g = new THREE.Group();
  const m = silver();
  const handle = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.05, 0.72, 2, 0.02), m);
  handle.position.set(0, 0.035, 0.36);
  const blade = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.018, 0.74, 2, 0.008), m);
  blade.position.set(0.012, 0.025, -0.36);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 20, 1, false, 0, Math.PI), m);
  tip.position.set(0.012, 0.025, -0.73);
  tip.rotation.y = Math.PI / 2;
  g.add(handle, blade, tip);
  return shade(g);
}

// A silver dome with a red bow on the knob.
export function cloche(r = 1.6) {
  const g = new THREE.Group();
  const m = mat(0xF2F4F7, { roughness: 0.2, metalness: 0.3, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(lathe([[r, 0], [r, 0.06], [r * 0.95, 0.38], [r * 0.78, 0.75], [r * 0.48, 1.0], [0, 1.1]], 72), m);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 10, 72), m);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.1, 16), m);
  stem.position.y = 1.13;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 12), m);
  knob.position.y = 1.24;
  g.add(dome, rim, stem, knob);
  const bow = new THREE.Group();
  const rm = mat(C.red, { roughness: 0.45 });
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 28), rm);
    loop.scale.set(1.3, 0.8, 1);
    loop.position.set(s * 0.22, 0, 0);
    loop.rotation.z = s * 0.35;
    bow.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.02), rm);
    tail.position.set(s * 0.09, -0.16, 0.02);
    tail.rotation.z = s * 0.45;
    bow.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 10), rm);
  bow.add(knot);
  bow.position.set(0, 1.3, 0.1);
  g.add(bow);
  g.userData.bow = bow;
  return shade(g);
}
