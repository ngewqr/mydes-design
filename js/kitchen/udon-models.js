// Props and food for the udon: wide flat himokawa ribbons, a pot, a fryer, tempura, the bowl and
// a furoshiki cloth. All built from simple shapes; sizes in table units.
import * as THREE from 'three';
import { mat } from './models.js';

export const U = {
  dough: 0xEAD5A6,
  cooked: 0xF1E6CE,
  batter: 0xF6E8C2,
  fried: 0xDFA243,
  prawn: 0xE9B2A2,
  tail: 0xE2542E,
  potato: 0xF4C24C,
  skin: 0x8E3A5E,
  shiso: 0x4C8E3A,
  broth: 0xC88A3A,
  water: 0xDDEBEE,
  oil: 0xF0C058,
  steel: 0xD3D7DA,
  iron: 0x3A322D,
  glaze: 0x33241F,
  inside: 0x8A2E1E,
  gold: 0xD3A24C,
  onion: 0x6FAE3F,
  onionPale: 0xD9E99E,
  pink: 0xE77A92,
  white: 0xFBF7F0,
  wood: 0xD9B27C,
  gourd: 0xB4552C,
  indigo: '#2A4C78'
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lathe = (pts, segs = 56) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

export function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

// ---------- Noodles ----------

// A straight, wide, flat ribbon lying along z. Keeps its flat vertex positions so it can ripple.
export function ribbon(m, w = 0.5, L = 2.2) {
  const geo = new THREE.BoxGeometry(w, 0.06, L, 6, 1, 44);
  geo.userData.w = w;
  geo.userData.base = geo.attributes.position.array.slice();
  const r = new THREE.Mesh(geo, m);
  r.userData.wave = 0;
  return shade(r);
}

// Ripples a ribbon made with ribbon(): a soft wave along its length and a little twist across it.
export function wave(r, amp, phase = 0) {
  const p = r.geometry.attributes.position, b = r.geometry.userData.base;
  for (let i = 0; i < p.count; i++) {
    const x = b[i * 3], y = b[i * 3 + 1], z = b[i * 3 + 2];
    const edge = Math.pow((2 * x) / r.geometry.userData.w, 2) * Math.min(1, amp * 14) * 0.025;
    p.setXYZ(i, x, y - edge + amp * Math.sin(z * 4.2 + phase) + x * amp * 1.2 * Math.sin(z * 2.3 + phase * 0.7), z);
  }
  p.needsUpdate = true;
  r.geometry.computeVertexNormals();
  r.userData.wave = amp;
}

// One wide ribbon folded in soft waves, laid across the pot or bowl at an angle.
function foldedRibbon(m, L, w, angle, ox, oz, phase) {
  const geo = new THREE.BoxGeometry(w, 0.05, L, 6, 1, 60);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const fold = Math.sin(z * 2.9 + phase);
    const xx = x + 0.14 * Math.sin(z * 1.6 + phase);
    // Soft rounded edges, a gentle fold along the length and a slight twist.
    const yy = y - 0.05 * Math.pow((2 * x) / w, 2) + 0.08 * fold + x * 0.1 * Math.cos(z * 2.9 + phase);
    const ca = Math.cos(angle), sa = Math.sin(angle);
    p.setXYZ(i, xx * ca + z * sa + ox, yy, -xx * sa + z * ca + oz);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, m);
}

// Six wide ribbons piled loosely, grouped in three bites of two.
export function nest(m) {
  const g = new THREE.Group();
  const lay = [[0.2, -0.1, -0.15, 0.0], [1.25, 0.15, 0.05, 0.03], [2.3, -0.05, 0.2, 0.06], [0.75, 0.1, -0.05, 0.09], [1.8, -0.15, 0.1, 0.12], [2.8, 0.05, -0.1, 0.15]];
  const bites = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  lay.forEach(([a, ox, oz, y], i) => {
    const r = foldedRibbon(m, 1.62, 0.42, a, ox, oz, i * 1.7);
    r.position.y = y - 0.05;
    bites[i % 3].add(r);
  });
  bites.forEach((b, i) => { b.userData.kind = 'noodle'; b.userData.i = i; g.add(b); });
  g.userData.bites = bites;
  g.userData.ribbons = bites.flatMap((b) => b.children);
  return shade(g);
}

// Dough and noodles: the colour with a faint dusting of flour.
export function noodleMat(color, roughness) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(200,180,140,0.12)' : 'rgba(255,255,255,0.9)';
    g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return mat(color, { map: t, roughness });
}

// One ribbon hanging from the chopsticks, origin at the top.
export function strand(m, w = 0.4, L = 1.5) {
  const geo = new THREE.BoxGeometry(w, L, 0.04, 1, 36, 1);
  geo.translate(0, -L / 2, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setZ(i, z + 0.07 * Math.sin(y * 4.5) + x * 0.4 * Math.sin(y * 2.5));
  }
  geo.computeVertexNormals();
  return shade(new THREE.Mesh(geo, m));
}

// ---------- Cutting ----------

export function knife() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 1.15), mat(0xC9CED2, { roughness: 0.25, metalness: 0.55 }));
  blade.position.y = 0.21;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.05, 1.15), mat(0xEEF1F3, { roughness: 0.2, metalness: 0.5 }));
  edge.position.y = 0.03;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.6), mat(0x9A6A3E, { roughness: 0.6 }));
  handle.position.set(0, 0.47, -0.2);
  g.add(blade, edge, handle);
  return shade(g);
}

// ---------- Pots ----------

export function pot() {
  const g = new THREE.Group();
  const m = mat(U.steel, { roughness: 0.3, metalness: 0.35, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.02], [1.04, 0], [1.1, 0.05], [1.12, 0.86], [1.17, 0.9], [1.08, 0.9], [1.06, 0.1], [0, 0.08]], 64), m);
  g.add(body);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 20, Math.PI), m);
    h.position.set(s * 1.14, 0.74, 0);
    h.rotation.set(Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    g.add(h);
  }
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.06, 48), mat(U.water, { roughness: 0.1, transparent: true, opacity: 0.55 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.66;
  water.renderOrder = 2;
  g.add(water);
  g.userData.water = water;
  return shade(g);
}

export function fryer() {
  const g = new THREE.Group();
  const m = mat(U.iron, { roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.9, 0], [1.2, 0.2], [1.34, 0.62], [1.4, 0.66], [1.31, 0.66], [1.15, 0.24], [0.85, 0.07], [0, 0.07]], 64), m);
  g.add(body);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.16), m);
    h.position.set(s * 1.5, 0.62, 0);
    g.add(h);
  }
  const oil = new THREE.Mesh(new THREE.CircleGeometry(1.24, 48), mat(U.oil, { roughness: 0.08, transparent: true, opacity: 0.93, emissive: new THREE.Color(0x4A2E00) }));
  oil.rotation.x = -Math.PI / 2;
  oil.position.y = 0.46;
  oil.renderOrder = 2;
  g.add(oil);
  return shade(g);
}

// Little bubbles that swell and pop on a surface. Set .rate (bubbles a second) and call tick(dt).
export function bubbler(parent, { r = 1, y = 0.6, color = 0xffffff, size = 0.06, opacity = 0.85 } = {}) {
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const m = mat(color, { roughness: 0.15, transparent: true, opacity });
  const pool = [];
  let acc = 0;
  const spawn = (at) => {
    let s = pool.find((x) => !x.visible);
    if (!s) { s = new THREE.Mesh(geo, m); s.renderOrder = 3; parent.add(s); pool.push(s); }
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r;
    s.position.set(at ? at.x + (Math.random() - 0.5) * 0.5 : Math.cos(a) * rr, y, at ? at.z + (Math.random() - 0.5) * 0.5 : Math.sin(a) * rr);
    s.userData = { age: 0, life: 0.3 + Math.random() * 0.4, size: size * (0.5 + Math.random()) };
    s.visible = true;
  };
  return {
    rate: 0,
    burst(n, at) { for (let i = 0; i < n; i++) spawn(at); },
    tick(dt) {
      acc += this.rate * dt;
      while (acc >= 1) { acc -= 1; spawn(); }
      for (const s of pool) {
        if (!s.visible) continue;
        s.userData.age += dt;
        const a = s.userData.age / s.userData.life;
        if (a >= 1) { s.visible = false; continue; }
        s.scale.setScalar(Math.max(0.001, s.userData.size * Math.sin(Math.PI * Math.min(1, a * 0.8 + 0.1))));
        s.position.y = y + a * 0.03;
      }
    }
  };
}

// Bits that fly out and fall: flour, batter drips, splashes of oil, crumbs from a crunchy bite.
export function burst(k, at, { n = 12, colors = [0xffffff], size = 0.04, speed = 1.4, up = 1.8, life = 0.8, gravity = 7, floor = 0.03 } = {}) {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mats = colors.map((c) => mat(c, { roughness: 0.6 }));
  const parts = [];
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(geo, mats[i % mats.length]);
    p.position.copy(at);
    p.userData.s = size * (0.6 + Math.random() * 0.8);
    p.scale.setScalar(p.userData.s);
    p.userData.v = V((Math.random() - 0.5) * speed, up * (0.3 + Math.random() * 0.8), (Math.random() - 0.5) * speed);
    p.castShadow = true;
    k.stage.add(p);
    parts.push(p);
  }
  let t = 0;
  const tick = (dt) => {
    t += dt;
    for (const p of parts) {
      const v = p.userData.v;
      v.y -= gravity * dt;
      p.position.addScaledVector(v, dt);
      if (p.position.y < floor) { p.position.y = floor; v.set(0, 0, 0); }
      p.rotation.x += dt * 6;
      if (t > life) p.scale.setScalar(Math.max(0.001, p.userData.s * (1 - (t - life) / 0.3)));
    }
    if (t > life + 0.3) {
      k.tickers.delete(tick);
      for (const p of parts) k.stage.remove(p);
    }
  };
  k.tickers.add(tick);
}

// ---------- Tempura ----------

// A craggy shell of batter: a sphere with bumps, scaled to fit around the food.
let shellGeo = null;
function shellGeometry() {
  if (shellGeo) return shellGeo;
  const geo = new THREE.SphereGeometry(1, 36, 22);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 13.1 + y * 7.3) * Math.sin(y * 9.7 + z * 11.3) * Math.sin(z * 8.9 + x * 5.1);
    const s = 1 + 0.09 * n + 0.03 * Math.sin(x * 31 + z * 23);
    p.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  shellGeo = geo;
  return geo;
}

function addCoat(g, pos, radii, { opacity = 1, crumbsN = 16 } = {}) {
  const cm = mat(U.batter, { roughness: 0.75, transparent: opacity < 1, opacity });
  const coat = new THREE.Mesh(shellGeometry(), cm);
  coat.position.copy(pos);
  coat.userData.base = radii.clone();
  coat.scale.setScalar(0.001);
  coat.visible = false;
  const crumbs = new THREE.Group();
  const bitGeo = new THREE.IcosahedronGeometry(1, 0);
  const bm = mat(U.fried, { roughness: 0.7 });
  for (let i = 0; i < crumbsN; i++) {
    const b = new THREE.Mesh(bitGeo, bm);
    const dir = V(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).normalize();
    b.position.set(pos.x + dir.x * radii.x * 1.1, pos.y + dir.y * radii.y * 1.12, pos.z + dir.z * radii.z * 1.1);
    b.userData.s = 0.025 + Math.random() * 0.03;
    b.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    b.scale.setScalar(0.001);
    crumbs.add(b);
  }
  crumbs.visible = false;
  g.add(coat, crumbs);
  g.userData.coat = coat;
  g.userData.crumbs = crumbs;
  g.userData.opacity = opacity;
}

const cBatter = new THREE.Color(U.batter), cFried = new THREE.Color(U.fried);

// t = 0: wet batter, t = 1: puffed, crisp and golden.
export function fry(item, t) {
  const { coat, crumbs } = item.userData;
  coat.visible = crumbs.visible = true;
  coat.material.color.copy(cBatter).lerp(cFried, t);
  coat.material.roughness = 0.75 - 0.2 * t;
  if (item.userData.opacity < 1) coat.material.opacity = item.userData.opacity + (0.92 - item.userData.opacity) * t;
  coat.scale.copy(coat.userData.base).multiplyScalar(1 + 0.16 * t);
  crumbs.children.forEach((c, i) => c.scale.setScalar(Math.max(0.001, c.userData.s * Math.min(1, Math.max(0, t * 1.8 - (i % 5) * 0.15)))));
}

export function prawn() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 14), mat(U.prawn, { roughness: 0.4 }));
  body.scale.set(0.72, 0.2, 0.22);
  body.position.x = -0.06;
  g.add(body);
  const ring = mat(0xF2C9BC, { roughness: 0.4 });
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 20), ring);
    const x = -0.24 + i * 0.13;
    const k = Math.sqrt(Math.max(0.05, 1 - Math.pow((x + 0.06) / 0.36, 2)));
    r.scale.set(0.1 * k, 0.1 * k, 0.11 * k);
    r.rotation.y = Math.PI / 2;
    r.position.x = x;
    g.add(r);
  }
  const tm = mat(U.tail, { roughness: 0.4 });
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 10), tm);
    fin.rotation.set(0, s * 0.45, -Math.PI / 2);
    fin.scale.set(1, 1, 0.32);
    fin.position.set(0.42, 0.02, s * 0.05);
    g.add(fin);
  }
  addCoat(g, V(-0.07, 0.01, 0), V(0.4, 0.15, 0.17), { crumbsN: 18 });
  g.userData.kind = 'prawn';
  return shade(g);
}

export function sweetPotato() {
  const g = new THREE.Group();
  const flesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 32), mat(U.potato, { roughness: 0.65 }));
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.092, 32, 1, true), mat(U.skin, { roughness: 0.6 }));
  flesh.scale.set(1.15, 1, 0.9);
  skin.scale.set(1.15, 1, 0.9);
  g.add(flesh, skin);
  addCoat(g, V(0, 0, 0), V(0.38, 0.1, 0.31), { crumbsN: 14 });
  g.userData.kind = 'potato';
  return shade(g);
}

export function shiso() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const tooth = i % 2 ? 1 : 1.07;
    const x = Math.cos(a) * 0.42 * tooth, y = Math.sin(a) * 0.27 * (1 - 0.35 * Math.cos(a)) * tooth;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  const leaf = new THREE.Mesh(new THREE.ShapeGeometry(s), mat(U.shiso, { roughness: 0.6, side: THREE.DoubleSide }));
  leaf.rotation.x = -Math.PI / 2;
  leaf.position.y = 0.02;
  const vein = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.012, 0.018), mat(0x86B86A, { roughness: 0.6 }));
  vein.position.y = 0.025;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), mat(0x5E9A48));
  stem.rotation.z = Math.PI / 2;
  stem.position.set(0.48, 0.02, 0);
  g.add(leaf, vein, stem);
  addCoat(g, V(-0.02, 0.01, 0), V(0.4, 0.05, 0.28), { opacity: 0.55, crumbsN: 10 });
  g.userData.kind = 'shiso';
  return shade(g);
}

// A steel tray with a sheet of paper that can be shown once the tempura comes out of the oil.
export function tray(w = 4.2, d = 0.9) {
  const g = new THREE.Group();
  const m = mat(U.steel, { roughness: 0.3, metalness: 0.35 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), m);
  base.position.y = 0.02;
  g.add(base);
  for (const [x, z, sx, sz] of [[0, d / 2, w, 0.04], [0, -d / 2, w, 0.04], [w / 2, 0, 0.04, d], [-w / 2, 0, 0.04, d]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.1, sz), m);
    r.position.set(x, 0.05, z);
    g.add(r);
  }
  const paper = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.01, d - 0.18), mat(0xFBF6EA, { roughness: 0.95 }));
  paper.position.y = 0.05;
  paper.rotation.y = 0.02;
  paper.scale.setScalar(0.001);
  g.add(paper);
  g.userData.paper = paper;
  return shade(g);
}

// ---------- Serving ----------

export const BOWL_TOP = 0.88;
const INNER = [[1.25, 0.88], [1.02, 0.5], [0.6, 0.2], [0, 0.17]];
// The inside radius of the udon bowl at height y.
export function bowlR(y) {
  for (let i = 0; i < INNER.length - 1; i++) {
    const [r0, y0] = INNER[i], [r1, y1] = INNER[i + 1];
    if (y <= y0 && y >= y1) return r1 + (r0 - r1) * ((y - y1) / (y0 - y1));
  }
  return y > INNER[0][1] ? INNER[0][0] : 0;
}

export function udonBowl() {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(lathe([[0, 0], [0.55, 0], [0.6, 0.03], [0.6, 0.11], [0.68, 0.13], [1.0, 0.4], [1.23, 0.76], [1.3, 0.88]], 72), mat(U.glaze, { roughness: 0.3, side: THREE.DoubleSide }));
  const inner = new THREE.Mesh(lathe(INNER, 72), mat(U.inside, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.275, 0.03, 8, 80), mat(U.gold, { roughness: 0.35, metalness: 0.3 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.88;
  g.add(outer, inner, rim);
  const broth = new THREE.Mesh(new THREE.CircleGeometry(1, 64), mat(U.broth, { roughness: 0.05, transparent: true, opacity: 0.55 }));
  broth.rotation.x = -Math.PI / 2;
  broth.renderOrder = 2;
  broth.visible = false;
  g.add(broth);
  g.userData.broth = broth;
  shade(g);
  broth.castShadow = false;
  return g;
}

export function setBroth(b, level) {
  const broth = b.userData.broth;
  broth.visible = level > 0.18;
  broth.position.y = level;
  const r = bowlR(level);
  broth.scale.set(r, r, 1);
}

export function pitcher() {
  const g = new THREE.Group();
  const m = mat(0xE8DCC6, { roughness: 0.5 });
  const body = new THREE.Mesh(lathe([[0, 0], [0.28, 0], [0.34, 0.12], [0.36, 0.38], [0.31, 0.56], [0.29, 0.6], [0, 0.6]], 40), m);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.03, 8, 40), mat(0x3B5E86, { roughness: 0.4 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.3;
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.32, 14), m);
  spout.rotation.z = Math.PI / 2 + 0.5;
  spout.position.set(-0.4, 0.5, 0);
  const tip = new THREE.Object3D();
  tip.position.set(-0.55, 0.58, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 20, Math.PI), m);
  handle.position.set(0.36, 0.34, 0);
  handle.rotation.z = -Math.PI / 2;
  g.add(body, band, spout, tip, handle);
  g.userData.tip = tip;
  return shade(g);
}

export function stream() {
  const geo = new THREE.CylinderGeometry(0.045, 0.06, 1, 10);
  geo.translate(0, -0.5, 0);
  const s = new THREE.Mesh(geo, mat(U.broth, { roughness: 0.05, transparent: true, opacity: 0.8 }));
  s.visible = false;
  return s;
}

// Spring onion rings in a small pile.
export function onions(n = 22, spread = 0.2) {
  const g = new THREE.Group();
  const geo = new THREE.TorusGeometry(0.05, 0.018, 6, 14);
  const ms = [mat(U.onion, { roughness: 0.5 }), mat(U.onionPale, { roughness: 0.5 })];
  for (let i = 0; i < n; i++) {
    const r = new THREE.Mesh(geo, ms[i % 3 === 0 ? 1 : 0]);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * spread;
    r.position.set(Math.cos(a) * d, 0.015 + Math.random() * 0.04, Math.sin(a) * d);
    r.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.8, 0, Math.random() * 3);
    g.add(r);
  }
  return shade(g);
}

export function saucer(r = 0.42) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [r * 0.6, 0], [r * 0.7, 0.03], [r, 0.1], [r * 0.96, 0.11], [r * 0.66, 0.05], [0, 0.045]], 40), mat(0xFBF8F2, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.014, 6, 40), mat(0x3B5E86, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.105;
  g.add(body, rim);
  return shade(g);
}

// A slice of kamaboko fish cake: white, with a pink edge along the arch.
export function kamaboko() {
  const g = new THREE.Group();
  const d = (r) => {
    const s = new THREE.Shape();
    s.moveTo(-r, 0);
    s.absarc(0, 0, r, Math.PI, 0, true);
    s.lineTo(-r, 0);
    return s;
  };
  const inner = new THREE.Group();
  const pink = new THREE.Mesh(new THREE.ExtrudeGeometry(d(0.3), { depth: 0.07, bevelEnabled: false, curveSegments: 20 }), mat(U.pink, { roughness: 0.5 }));
  const white = new THREE.Mesh(new THREE.ExtrudeGeometry(d(0.25), { depth: 0.074, bevelEnabled: false, curveSegments: 20 }), mat(U.white, { roughness: 0.45 }));
  white.position.z = -0.002;
  inner.add(pink, white);
  inner.scale.set(1, 0.7, 1);
  inner.rotation.x = -Math.PI / 2;
  inner.position.set(0, 0.075, 0.1);
  g.add(inner);
  return shade(g);
}

export function board() {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.55), mat(U.wood, { roughness: 0.7 }));
  b.position.y = 0.03;
  const g = new THREE.Group();
  g.add(b);
  return shade(g);
}

// A gourd-shaped shichimi pot.
export function gourd() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0], [0.15, 0.01], [0.19, 0.1], [0.16, 0.24], [0.09, 0.31], [0.12, 0.39], [0.11, 0.48], [0.05, 0.54], [0, 0.55]], 32), mat(U.gourd, { roughness: 0.3 }));
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 20), mat(0xD9A441, { roughness: 0.4 }));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.31;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 14), mat(0x2A1A14, { roughness: 0.5 }));
  cap.position.y = 0.56;
  g.add(body, tie, cap);
  return shade(g);
}

// Red pepper flakes, chilli and sesame specks.
export const SPECK_COLS = [0xC8402A, 0xE0672E, 0x7A1F16, 0x2A1A14, 0xD99A3A];
export function specks(n = 44, spread = 0.42) {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.03, 0.012, 0.024);
  const ms = SPECK_COLS.map((c) => mat(c, { roughness: 0.6 }));
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(geo, ms[i % ms.length]);
    const a = Math.random() * Math.PI * 2, d = Math.pow(Math.random(), 0.7) * spread;
    s.position.set(Math.cos(a) * d, 0, Math.sin(a) * d * 0.8);
    s.rotation.y = Math.random() * 3;
    g.add(s);
  }
  return g;
}

// ---------- Gift ----------

export function bowlLid() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(lathe([[1.34, 0], [1.3, 0.16], [1.12, 0.4], [0.7, 0.56], [0, 0.6]], 72), mat(U.glaze, { roughness: 0.3, side: THREE.DoubleSide }));
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 28), mat(U.glaze, { roughness: 0.3 }));
  knob.position.y = 0.62;
  g.add(dome, knob);
  return shade(g);
}

function waves() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = U.indigo;
  g.fillRect(0, 0, 256, 256);
  g.lineWidth = 3.5;
  g.strokeStyle = 'rgba(246, 239, 226, 0.85)';
  const R = 32;
  for (let row = 0; row < 10; row++) {
    for (let col = -1; col < 6; col++) {
      const x = col * R * 2 + (row % 2) * R, y = row * R * 0.5 + R;
      g.fillStyle = U.indigo;
      g.beginPath(); g.arc(x, y, R, Math.PI, 0); g.fill();
      for (const rr of [R - 3, R * 0.68, R * 0.38]) { g.beginPath(); g.arc(x, y, rr, Math.PI, 0); g.stroke(); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 2);
  t.anisotropy = 4;
  return t;
}

// An indigo furoshiki gathered over the bowl and tied on top with two ears.
export function furoshiki() {
  const g = new THREE.Group();
  const tex = waves();
  const m = mat(0xffffff, { map: tex, roughness: 0.85, side: THREE.DoubleSide });
  const geo = lathe([[1.66, 0], [1.62, 0.1], [1.54, 0.45], [1.46, 0.88], [1.32, 1.24], [1.02, 1.54], [0.6, 1.72], [0.32, 1.8]], 80);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x), r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const f = 1 + (0.035 * Math.sin(a * 9) + 0.02 * Math.sin(a * 4 + 1)) * (0.4 + y / 1.8);
    p.setX(i, x * f);
    p.setZ(i, z * f);
  }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, m);
  g.add(cloth);
  const knot = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), m);
  ball.scale.set(1.15, 0.7, 1);
  knot.add(ball);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 16), m);
    ear.scale.set(1, 1, 0.35);
    ear.position.set(s * 0.42, 0.34, 0.05);
    ear.rotation.set(-0.35, 0, -s * 0.8);
    knot.add(ear);
  }
  knot.position.y = 1.82;
  g.add(knot);
  g.userData = { cloth, knot };
  return shade(g);
}

export function rollingPin() {
  const g = new THREE.Group();
  const m = mat(0xD8B07A, { roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.2, 24), m);
  body.rotation.z = Math.PI / 2;
  g.add(body);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.4, 12), mat(0xB98A52, { roughness: 0.5 }));
    h.rotation.z = Math.PI / 2;
    h.position.x = s * 1.8;
    g.add(h);
  }
  return shade(g);
}

// A wire strainer basket for draining the noodles.
export function strainer() {
  const g = new THREE.Group();
  const m = mat(0xB9BEC2, { roughness: 0.3, metalness: 0.5, wireframe: true });
  const basket = new THREE.Mesh(new THREE.SphereGeometry(0.92, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m);
  basket.scale.y = 0.5;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.03, 8, 48), mat(0xB9BEC2, { roughness: 0.3, metalness: 0.5 }));
  rim.rotation.x = Math.PI / 2;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 8), mat(0x9A6A3E, { roughness: 0.6 }));
  handle.rotation.z = Math.PI / 2 - 0.35;
  handle.position.set(1.45, 0.2, 0);
  g.add(basket, rim, handle);
  return shade(g);
}

// ---------- Spills ----------
// A flat pool of broth or water spilt on the table.
export function puddle(color, opacity = 0.85) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat(color, { roughness: 0.08, transparent: true, opacity }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

// A hairline crack across dry dough, laid on a strip.
export function crack(len = 0.3) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, len), mat(0xA88C60, { roughness: 0.95 }));
  m.rotation.y = (Math.random() - 0.5) * 1.2;
  return m;
}
