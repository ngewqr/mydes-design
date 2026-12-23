// Props and food for the pizza, built from simple shapes. The pie is eight wedges from the start,
// so it can be rolled, topped and baked as one round and then pulled apart into slices.
import * as THREE from 'three';
import { C, mat } from './models.js';

export const K = {
  dough: 0xF1DCAE,
  crust: 0xCF8840,
  cheese: 0xF3D274,
  melted: 0xF4C554,
  cheddar: 0xF0A23A,
  cheddarMelted: 0xE88A22,
  parmesan: 0xF7EFD6,
  parmesanMelted: 0xF2DDA4,
  pepperoni: 0xC0402F,
  pepperoniBaked: 0x8F2A1E,
  mushroom: 0xEADCC2,
  mushroomEdge: 0xA47C55,
  olive: 0x2D2926,
  basil: 0x3F8F3B,
  basilBaked: 0x2C6A2B,
  wood: 0xD8B07C,
  stone: 0xC9B79E,
  box: 0xD7AE78,
  metal: 0xC9CED4
};

export const SLICES = 8;
export const W = (Math.PI * 2) / SLICES;
export const TYPES = ['pepperoni', 'mushroom', 'olive', 'basil'];

export function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const once = (f) => { let v = null; return () => v || (v = f()); };
const lathe = (pts, segs = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

// A small seeded random, so a gifted pizza always looks the same.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Textures ----------
// Each sauce has its own look: tomato, pesto and garlic cream.
export const SAUCES = {
  tomato: { name: 'Tomato', base: '#B5321D', dark: 'rgba(140,30,15,0.5)', light: 'rgba(230,90,60,0.35)', herb: 'rgba(70,95,35,0.85)', pool: 0x9E2614 },
  pesto: { name: 'Pesto', base: '#5B8A2E', dark: 'rgba(40,70,20,0.55)', light: 'rgba(150,180,80,0.4)', herb: 'rgba(240,225,170,0.8)', pool: 0x3F6A22 },
  cream: { name: 'Garlic cream', base: '#F0E4C8', dark: 'rgba(205,185,140,0.5)', light: 'rgba(255,250,235,0.6)', herb: 'rgba(80,110,50,0.8)', pool: 0xE6D8B6 }
};
const sauceTexs = {};
export function sauceTex(kind = 'tomato') {
  if (sauceTexs[kind]) return sauceTexs[kind];
  const S = SAUCES[kind];
  const t = canvasTex(256, 256, (g) => {
    const R = rng(3);
    g.fillStyle = S.base;
    g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2, r = 104 + R() * 10;
      g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 7 + R() * 6, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 40; i++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 100;
      g.fillStyle = R() < 0.5 ? S.dark : S.light;
      g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4 + R() * 10, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 70; i++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 104;
      g.fillStyle = R() < 0.6 ? S.herb : 'rgba(90,40,20,0.5)';
      g.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2 + R() * 2, 1.5 + R() * 2);
    }
  });
  t.center.set(0.5, 0.5);
  return (sauceTexs[kind] = t);
}

const meltTex = once(() => canvasTex(256, 256, (g) => {
  const R = rng(11);
  const cols = ['#F6D06A', '#F3C65A', '#F8DA80', '#F1C04F'];
  for (let i = 0; i < 230; i++) {
    const a = R() * Math.PI * 2, r = Math.pow(R(), 0.7) * 100;
    g.fillStyle = cols[i % cols.length];
    g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 7 + R() * 11, 6 + R() * 9, R() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 30; i++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 96;
    g.fillStyle = `rgba(${196 + R() * 20},${118 + R() * 30},40,0.7)`;
    g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 2 + R() * 5, 2 + R() * 3, R() * 3, 0, Math.PI * 2); g.fill();
  }
}));

const woodTex = once(() => canvasTex(512, 512, (g, w, h) => {
  const R = rng(5);
  g.fillStyle = '#C98F57'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4 + R() * 8) {
    g.strokeStyle = `rgba(110,60,25,${0.05 + R() * 0.08})`;
    g.lineWidth = 1 + R() * 2.5;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 70 + y) * 3);
    g.stroke();
  }
}));

const brickTex = once(() => canvasTex(256, 128, (g, w, h) => {
  const R = rng(9);
  g.fillStyle = '#EAD8C2'; g.fillRect(0, 0, w, h);
  const bh = 16, bw = 32;
  for (let row = 0; row < h / bh; row++) {
    for (let x = -bw; x < w; x += bw) {
      const off = row % 2 ? bw / 2 : 0, l = 150 + R() * 40;
      g.fillStyle = `rgb(${l + 40},${l * 0.55},${l * 0.38})`;
      g.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
    }
  }
}, [10, 3]));

const lidTex = once(() => canvasTex(512, 512, (g, w, h) => {
  const R = rng(13);
  g.fillStyle = '#D9B07B'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(120,80,40,${R() * 0.08})`;
    g.fillRect(R() * w, R() * h, 2 + R() * 30, 1);
  }
  g.strokeStyle = '#B5321D'; g.lineWidth = 10;
  g.beginPath(); g.arc(w / 2, h / 2, 150, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.arc(w / 2, h / 2, 132, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#B5321D'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 84px sans-serif'; g.fillText('PIZZA', w / 2, h / 2 + 4);
  g.font = '600 26px sans-serif'; g.fillText('hot from the oven', w / 2, h / 2 + 64);
  // A little slice drawn above the word.
  g.beginPath(); g.moveTo(w / 2 - 34, h / 2 - 78); g.lineTo(w / 2 + 34, h / 2 - 78); g.lineTo(w / 2, h / 2 - 40); g.closePath(); g.fill();
  g.fillStyle = '#D9B07B';
  for (const [x, y] of [[-14, -70], [10, -66], [-2, -56]]) { g.beginPath(); g.arc(w / 2 + x, h / 2 + y, 4.5, 0, Math.PI * 2); g.fill(); }
}));

// ---------- The pie ----------
// Each wedge is one part of a lathe. Its vertices are stored twice, as a dough ball and as a
// rolled-out base with a raised crust, and rolling the dough moves between the two.
const NP = 64;
function resample(pts, n) {
  const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
  const out = []; let si = 0, acc = 0;
  for (let j = 0; j < n; j++) {
    const target = (total * j) / (n - 1);
    while (si < segs.length - 1 && acc + segs[si] < target) { acc += segs[si]; si++; }
    const f = segs[si] ? Math.min(1, (target - acc) / segs[si]) : 0;
    const a = pts[si], b = pts[si + 1];
    out.push(new THREE.Vector2(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f));
  }
  return out;
}
const BALL = (() => {
  const p = [];
  for (let i = 0; i <= 48; i++) { const th = Math.PI * (1 - i / 48); p.push([0.8 * Math.sin(th) + 0.001, 0.55 * (1 + Math.cos(th))]); }
  return resample(p, NP);
})();
const DISC = (() => {
  const p = [[0.001, 0], [1.46, 0], [1.575, 0.05]];
  for (let i = 0; i <= 16; i++) { const a = -0.35 + ((Math.PI + 0.35) * i) / 16; p.push([1.45 + 0.14 * Math.cos(a), 0.11 + 0.14 * Math.sin(a)]); }
  p.push([1.24, 0.08], [0.001, 0.08]);
  return resample(p, NP);
})();
export const PIE_R = 1.6;
const wedgeGeo = (pts, i) => new THREE.LatheGeometry(pts, 8, Math.PI / 2 - (i + 1) * W, W);
const wedgeDisc = (r, i) => { const g = new THREE.CircleGeometry(r, 10, -(i + 1) * W, W); g.rotateX(-Math.PI / 2); return g; };

// Height of the dough top at distance r from the middle, part way through rolling.
export function doughHeight(r, t) {
  const hb = r < 0.8 ? 0.55 * (1 + Math.sqrt(1 - (r / 0.8) ** 2)) : 0;
  const hd = r < 1.58 ? (r > 1.3 ? 0.25 : 0.08) : 0;
  return hb + (hd - hb) * t;
}

export function pieMats() {
  return {
    dough: mat(K.dough, { roughness: 0.85, side: THREE.DoubleSide }),
    sauce: mat(0xffffff, { map: sauceTex('tomato'), alphaTest: 0.5, roughness: 0.42 }),
    pool: mat(SAUCES.tomato.pool, { roughness: 0.12 }),
    hole: mat(0x5A3A22, { roughness: 1 }),
    melt: mat(0xffffff, { map: meltTex(), transparent: true, opacity: 0, depthWrite: false, roughness: 0.38 }),
    shred: mat(K.cheese, { roughness: 0.65 }),
    cheddar: mat(K.cheddar, { roughness: 0.6 }),
    parmesan: mat(K.parmesan, { roughness: 0.8 }),
    pepperoni: mat(K.pepperoni, { roughness: 0.5 }),
    mushroom: mat(K.mushroom, { roughness: 0.8 }),
    mushroomEdge: mat(K.mushroomEdge, { roughness: 0.8 }),
    olive: mat(K.olive, { roughness: 0.28 }),
    basil: mat(K.basil, { roughness: 0.55, side: THREE.DoubleSide })
  };
}

export function pie(m) {
  const g = new THREE.Group();
  g.userData.slices = [];
  for (let i = 0; i < SLICES; i++) {
    const s = new THREE.Group();
    const geo = wedgeGeo(BALL, i);
    const a = geo.attributes.position.array.slice();
    const b = wedgeGeo(DISC, i).attributes.position.array.slice();
    const dough = new THREE.Mesh(geo, m.dough);
    const sauce = new THREE.Mesh(wedgeDisc(1.3, i), m.sauce);
    sauce.position.y = 0.086;
    sauce.visible = false;
    const melt = new THREE.Mesh(wedgeDisc(1.32, i), m.melt);
    melt.position.y = 0.112;
    melt.visible = false;
    // Too much sauce pools in the middle.
    const pool = new THREE.Mesh(wedgeDisc(0.8, i), m.pool);
    pool.position.y = 0.09;
    pool.visible = false;
    const shreds = new THREE.Group(), tops = new THREE.Group(), holes = new THREE.Group();
    s.add(dough, sauce, pool, melt, shreds, tops, holes);
    shade(s);
    melt.castShadow = false;
    sauce.castShadow = false;
    const mid = (i + 0.5) * W;
    s.userData = { i, mid, dir: new THREE.Vector3(Math.cos(mid), 0, Math.sin(mid)), push: new THREE.Vector3(), dough, sauce, pool, melt, shreds, tops, holes, a, b };
    pool.castShadow = false;
    g.add(s);
    g.userData.slices.push(s);
  }
  return g;
}

export function setRoll(p, t) {
  for (const s of p.userData.slices) {
    const { a, b, dough } = s.userData;
    const pos = dough.geometry.attributes.position, arr = pos.array;
    for (let j = 0; j < arr.length; j++) arr[j] = a[j] + (b[j] - a[j]) * t;
    pos.needsUpdate = true;
    dough.geometry.computeVertexNormals();
    dough.geometry.computeBoundingSphere();
  }
}

export const sliceAt = (x, z) => Math.floor((((Math.atan2(z, x) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / W) % SLICES;

// Keeps a piece inside one slice, so it never hangs over a cut.
export function settle(x, z, maxR, size) {
  let r = Math.hypot(x, z);
  if (r > maxR) { x *= maxR / r; z *= maxR / r; r = maxR; }
  const i = sliceAt(x, z);
  let a = Math.atan2(z, x);
  if (a < 0) a += Math.PI * 2;
  const m = Math.min(W / 2, size / Math.max(r, 0.05));
  a = Math.min((i + 1) * W - m, Math.max(i * W + m, a));
  return { i, x: Math.cos(a) * r, z: Math.sin(a) * r };
}

const shredGeo = once(() => new THREE.CapsuleGeometry(0.022, 0.13, 2, 6).rotateZ(Math.PI / 2));
const CHEESE_MAT = { mozzarella: 'shred', cheddar: 'cheddar', parmesan: 'parmesan' };
export function shred(m, type = 'mozzarella') {
  const s = new THREE.Mesh(shredGeo(), m[CHEESE_MAT[type] || 'shred']);
  if (type === 'parmesan') s.scale.setScalar(0.7);
  s.castShadow = true;
  return s;
}

// A tear in dough rolled too thin: a ragged dark gap.
const holeGeo = once(() => {
  const s = new THREE.Shape();
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = 1 + 0.35 * Math.sin(i * 2.7) * Math.cos(i * 1.3);
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.6); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.6);
  }
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
});
export function hole(m, size) {
  const h = new THREE.Mesh(holeGeo(), m.hole);
  h.scale.setScalar(size);
  return h;
}

// ---------- Toppings ----------
const pepGeo = once(() => new THREE.CylinderGeometry(0.17, 0.17, 0.035, 28));
const mushGeo = once(() => {
  const s = new THREE.Shape();
  s.moveTo(0.17, 0);
  s.absarc(0, 0, 0.17, 0, Math.PI, false);
  s.lineTo(-0.06, 0); s.lineTo(-0.065, -0.14);
  s.quadraticCurveTo(0, -0.17, 0.065, -0.14);
  s.lineTo(0.06, 0); s.lineTo(0.17, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false, curveSegments: 12 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -0.01);
  return g;
});
const oliveGeo = once(() => new THREE.TorusGeometry(0.068, 0.034, 10, 22).rotateX(Math.PI / 2));
const leafGeo = once(() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.19);
  s.quadraticCurveTo(0.15, -0.04, 0, 0.2);
  s.quadraticCurveTo(-0.15, -0.04, 0, -0.19);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.25 * p.getX(i) ** 2 * 4 + 0.02 * Math.sin(p.getZ(i) * 12));
  g.computeVertexNormals();
  return g;
});

export function topping(type, m, R = Math.random) {
  const g = new THREE.Group();
  if (type === 'pepperoni') {
    const p = new THREE.Mesh(pepGeo(), m.pepperoni);
    p.position.y = 0.018;
    g.add(p);
  } else if (type === 'mushroom') {
    for (let k = 0; k < 2; k++) {
      const edge = new THREE.Mesh(mushGeo(), m.mushroomEdge);
      edge.scale.set(1.12, 1, 1.12);
      const body = new THREE.Mesh(mushGeo(), m.mushroom);
      body.position.y = 0.004;
      const one = new THREE.Group();
      one.add(edge, body);
      one.position.set(k ? 0.09 : -0.06, k * 0.012, k ? -0.07 : 0.05);
      one.rotation.y = k ? 2.4 : -0.3;
      g.add(one);
    }
  } else if (type === 'olive') {
    for (const [x, z] of [[-0.09, 0.04], [0.08, -0.05], [0.02, 0.1]]) {
      const o = new THREE.Mesh(oliveGeo(), m.olive);
      o.position.set(x, 0.03, z);
      g.add(o);
    }
  } else {
    for (let k = 0; k < 2; k++) {
      const l = new THREE.Mesh(leafGeo(), m.basil);
      l.position.set(k * 0.1 - 0.05, 0.015 + k * 0.01, k * 0.06);
      l.rotation.y = k * 2.1 + R() * 0.4;
      g.add(l);
    }
  }
  g.rotation.y = R() * Math.PI * 2;
  g.userData.type = type;
  return shade(g);
}

// ---------- Props ----------
export function board() {
  const g = new THREE.Group();
  const edge = mat(0xB57B45, { roughness: 0.7 });
  const top = mat(0xffffff, { map: woodTex(), roughness: 0.75 });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.78, 0.1, 80), [edge, top, edge]);
  b.position.y = 0.05;
  g.add(b);
  shade(g);
  // A dusting of flour.
  const R = rng(21);
  const fm = mat(0xFFFDF8, { transparent: true, opacity: 0.55, depthWrite: false, roughness: 1 });
  for (let i = 0; i < 46; i++) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.02 + R() * 0.06, 10), fm);
    f.rotation.x = -Math.PI / 2;
    const a = R() * Math.PI * 2, r = 0.9 + R() * 0.8;
    f.position.set(Math.cos(a) * r, 0.102, Math.sin(a) * r);
    g.add(f);
  }
  return g;
}

export function ramekin(type, m) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [0.27, 0], [0.31, 0.03], [0.34, 0.22], [0.31, 0.23], [0.29, 0.05], [0, 0.05]]), mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.012, 8, 40), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.226;
  g.add(body, rim);
  const R = rng(type.length * 7);
  for (const [x, z, y] of [[-0.08, 0.06, 0.1], [0.08, -0.05, 0.12], [0.02, 0.1, 0.15], [-0.03, -0.08, 0.16]]) {
    const t = topping(type, m, R);
    t.scale.setScalar(0.85);
    t.position.set(x, y, z);
    g.add(t);
  }
  return shade(g);
}

export function rollingPin() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.1, 32), mat(0xE2C08E, { roughness: 0.55 }));
  body.rotation.z = Math.PI / 2;
  g.add(body);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 16), mat(0xB4834F, { roughness: 0.5 }));
    h.rotation.z = Math.PI / 2;
    h.position.x = s * 1.26;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 10), mat(0xB4834F, { roughness: 0.5 }));
    knob.position.x = s * 1.48;
    // Small grooves so the roll can be seen turning.
    for (const x of [0.5, 0.95]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.161, 0.008, 6, 32), mat(0xC9A06C, { roughness: 0.6 }));
      r.rotation.y = Math.PI / 2;
      r.position.x = s * x;
      g.add(r);
    }
    g.add(h, knob);
  }
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.02, 0.05), mat(0xC9A06C, { roughness: 0.6 }));
  stripe.position.y = 0.155;
  g.add(stripe);
  return shade(g);
}

export function ladle() {
  const g = new THREE.Group();
  const metal = mat(K.metal, { roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide });
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), metal);
  const sauce = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), mat(0xB5321D, { roughness: 0.4 }));
  sauce.rotation.x = -Math.PI / 2;
  sauce.position.y = -0.04;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.3, 12), metal);
  handle.position.set(0.32, 0.5, 0.3);
  handle.rotation.set(0.6, 0, -0.65);
  g.add(cup, sauce, handle);
  return shade(g);
}

export function cheeseBowl(m) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [0.3, 0], [0.34, 0.04], [0.46, 0.28], [0.43, 0.29], [0.31, 0.07], [0, 0.06]]), mat(0x7DA4B8, { roughness: 0.35, side: THREE.DoubleSide }));
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 12), m.shred);
  mound.scale.set(1, 0.32, 1);
  mound.position.y = 0.2;
  g.add(body, mound);
  const R = rng(4);
  for (let i = 0; i < 26; i++) {
    const s = shred(m);
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 0.3;
    s.position.set(Math.cos(a) * r, 0.28 + (0.3 - r) * 0.2, Math.sin(a) * r);
    s.rotation.set(R() * 0.6, R() * 3, R() * 0.6);
    g.add(s);
  }
  return shade(g);
}

// A pinch of cheese that follows the finger.
export function pinch(m) {
  const g = new THREE.Group();
  const R = rng(8);
  for (let i = 0; i < 14; i++) {
    const s = shred(m);
    s.position.set((R() - 0.5) * 0.22, R() * 0.12, (R() - 0.5) * 0.22);
    s.rotation.set(R() * 3, R() * 3, R() * 3);
    g.add(s);
  }
  return g;
}

// A small wood-fired oven: brick dome, an arched mouth and a chimney.
export function oven() {
  const g = new THREE.Group();
  const stone = mat(K.stone, { roughness: 0.9 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, 0.28, 56), stone);
  base.position.y = 0.14;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.32, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffffff, { map: brickTex(), roughness: 0.85 }));
  dome.scale.y = 0.82;
  dome.position.y = 0.28;
  const s = new THREE.Shape();
  s.moveTo(-1.15, 0); s.lineTo(-1.15, 0.35);
  s.absellipse(0, 0.35, 1.15, 0.62, Math.PI, 0, true);
  s.lineTo(1.15, 0); s.lineTo(0.96, 0); s.lineTo(0.96, 0.25);
  s.absellipse(0, 0.25, 0.96, 0.5, 0, Math.PI, false);
  s.lineTo(-0.96, 0); s.lineTo(-1.15, 0);
  const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 28 }), mat(0xD4825A, { roughness: 0.8 }));
  arch.position.set(0, 0.28, 0.95);
  const ms = new THREE.Shape();
  ms.moveTo(-0.96, 0); ms.lineTo(-0.96, 0.25);
  ms.absellipse(0, 0.25, 0.96, 0.5, Math.PI, 0, true);
  ms.lineTo(0.96, 0); ms.lineTo(-0.96, 0);
  const glow = mat(0x24140C, { emissive: new THREE.Color(0xFF7A2A), emissiveIntensity: 0.12, roughness: 1 });
  const mouth = new THREE.Mesh(new THREE.ShapeGeometry(ms, 28), glow);
  mouth.position.set(0, 0.281, 0.98);
  const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.55, 20), mat(0x8C7E70, { roughness: 0.8 }));
  chim.position.set(0, 1.45, 1.15);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 20), mat(0x6E635A, { roughness: 0.7 }));
  cap.position.set(0, 1.74, 1.15);
  // Flames at the side of the mouth, lit while baking.
  const flames = new THREE.Group();
  const fm = mat(0xFFB347, { emissive: new THREE.Color(0xFF7A1A), emissiveIntensity: 1.2, roughness: 1 });
  for (const [x, h, r] of [[-0.78, 0.36, 0.12], [-0.62, 0.26, 0.09], [0.76, 0.3, 0.1]]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), fm);
    f.position.set(x, 0.28 + h / 2, 1.08);
    f.userData.h = h;
    flames.add(f);
  }
  flames.scale.setScalar(0.001);
  g.add(base, dome, arch, mouth, chim, cap, flames);
  shade(g);
  mouth.castShadow = false;
  g.userData = { glow, flames, chimney: new THREE.Vector3(0, 1.85, 1.15) };
  return g;
}

export function peel() {
  const g = new THREE.Group();
  const wood = mat(0xE0BE88, { roughness: 0.65 });
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.04, 48), wood);
  head.position.y = 0.02;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.5), wood);
  handle.position.set(0, 0.025, 1.18);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.2), wood);
  neck.position.set(0, 0.02, 0.95);
  g.add(head, handle, neck);
  return shade(g);
}

// A pizza wheel. The group's origin is where the wheel touches the pizza; it rolls along local z.
export function cutter() {
  const g = new THREE.Group();
  const wheel = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 36), mat(K.metal, { roughness: 0.25, metalness: 0.7 }));
  disc.rotation.z = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 16), mat(0x8E949B, { roughness: 0.3, metalness: 0.6 }));
  hub.rotation.z = Math.PI / 2;
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), mat(0x8E949B, { roughness: 0.3, metalness: 0.6 }));
  wheel.add(disc, hub, mark);
  wheel.position.y = 0.24;
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3), mat(0x8E949B, { roughness: 0.3, metalness: 0.6 }));
  fork.position.set(0, 0.3, 0.14);
  fork.rotation.x = -0.5;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.62, 16), mat(C.red, { roughness: 0.4 }));
  handle.position.set(0, 0.5, 0.48);
  handle.rotation.x = Math.PI / 2 - 0.5;
  g.add(wheel, fork, handle);
  g.userData.wheel = wheel;
  return shade(g);
}

// A pizza server: a flat blade with its tip along local -z and a handle along +z.
export function server() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.05, 0.62); s.quadraticCurveTo(0, 0.66, -0.05, 0.62); s.lineTo(-0.3, 0);
  const bg = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false });
  bg.rotateX(-Math.PI / 2);
  const blade = new THREE.Mesh(bg, mat(K.metal, { roughness: 0.25, metalness: 0.65 }));
  blade.position.y = 0.01;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.3), mat(K.metal, { roughness: 0.25, metalness: 0.65 }));
  neck.position.set(0, 0.06, 0.13);
  neck.rotation.x = -0.35;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.55), mat(0x5A3A24, { roughness: 0.45 }));
  handle.position.set(0, 0.13, 0.5);
  g.add(blade, neck, handle);
  return shade(g);
}

// A pizza box: a tray, and a lid hinged at the back. The lid's pivot sits on the back edge.
export const BOX = 2.0;
export function pizzaBox() {
  const g = new THREE.Group();
  const card = mat(K.box, { roughness: 0.92 }), inner = mat(0xE6CCA0, { roughness: 0.95 });
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(BOX * 2, 0.03, BOX * 2), inner);
  bottom.position.y = 0.012;
  const walls = new THREE.Group();
  for (const [x, z, w, d] of [[0, -BOX + 0.025, BOX * 2, 0.05], [0, BOX - 0.025, BOX * 2, 0.05], [-BOX + 0.025, 0, 0.05, BOX * 2], [BOX - 0.025, 0, 0.05, BOX * 2]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), card);
    wall.position.set(x, 0.21, z);
    walls.add(wall);
  }
  const lid = new THREE.Group();
  lid.position.set(0, 0.42, -BOX);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(BOX * 2 + 0.08, 0.05, BOX * 2 + 0.08), card);
  panel.position.set(0, 0.025, BOX);
  const print = new THREE.Mesh(new THREE.PlaneGeometry(BOX * 2, BOX * 2), mat(0xffffff, { map: lidTex(), roughness: 0.9 }));
  print.rotation.x = -Math.PI / 2;
  print.position.set(0, 0.052, BOX);
  const front = new THREE.Mesh(new THREE.BoxGeometry(BOX * 2 + 0.08, 0.14, 0.04), card);
  front.position.set(0, -0.045, BOX * 2 + 0.02);
  lid.add(panel, print, front);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, BOX * 2 + 0.08), card);
    side.position.set(s * (BOX + 0.02), -0.045, BOX);
    lid.add(side);
  }
  g.add(bottom, walls, lid);
  shade(g);
  g.userData = { walls, lid, bottom };
  return g;
}

// Red string tied around the closed box, with a bow on top.
export function boxString() {
  const g = new THREE.Group();
  const m = mat(C.red, { roughness: 0.45 });
  const y = 0.478, e = BOX + 0.065;
  for (const rot of [0, Math.PI / 2]) {
    const run = new THREE.Group();
    const over = new THREE.Mesh(new THREE.BoxGeometry(e * 2, 0.025, 0.045), m);
    over.position.y = y;
    run.add(over);
    for (const s of [-1, 1]) {
      const down = new THREE.Mesh(new THREE.BoxGeometry(0.025, y, 0.045), m);
      down.position.set(s * e, y / 2, 0);
      run.add(down);
    }
    run.rotation.y = rot;
    g.add(run);
  }
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 32), m);
    bow.scale.set(1.3, 0.8, 1);
    bow.position.set(s * 0.28, y + 0.15, 0);
    bow.rotation.set(-0.5, 0, s * 0.3);
    g.add(bow);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.4), m);
    tail.position.set(s * 0.12, y + 0.01, 0.22);
    tail.rotation.y = s * 0.5;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), m);
  knot.position.y = y + 0.07;
  g.add(knot);
  return shade(g);
}
