// Props and food for the burgers, built from simple shapes. A burger is about one unit across.
// Food meshes get their own geometry so bites can be carved out of them later.
import * as THREE from 'three';
import { C, mat } from './models.js';

export const B = {
  raw: 0xD8837C,
  cooked: 0x6B3A22,
  crust: 0xC9822F,
  crumb: 0xF4E1B8,
  toast: 0xCF8A43,
  sesame: 0xFBF1D8,
  lettuce: 0x78B246,
  tomato: 0xD8402E,
  tomatoIn: 0xEE7656,
  cheese: 0xF6BC3A,
  melted: 0xF0A526,
  sauce: 0xC42E1D,
  iron: 0x4A4441,
  wood: 0xC98D55,
  kraft: 0xC89C6B,
  fry: 0xF2C45A
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lathe = (pts, segs = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// A long cutting board with soft corners and a light grain.
export function board(w = 4.1, dpt = 1.6) {
  const s = new THREE.Shape();
  const r = 0.28, x0 = -w / 2, y0 = -dpt / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  s.lineTo(x0 + w, y0 + dpt - r); s.quadraticCurveTo(x0 + w, y0 + dpt, x0 + w - r, y0 + dpt);
  s.lineTo(x0 + r, y0 + dpt); s.quadraticCurveTo(x0, y0 + dpt, x0, y0 + dpt - r);
  s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.03, bevelSegments: 3, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  const grain = canvasTexture(512, 128, (g, cw, ch) => {
    g.fillStyle = '#D19A60'; g.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = `rgba(120, 72, 30, ${0.05 + Math.random() * 0.06})`;
      g.lineWidth = 1 + Math.random() * 2;
      const y = Math.random() * ch;
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(cw * 0.3, y + (Math.random() - 0.5) * 18, cw * 0.7, y + (Math.random() - 0.5) * 18, cw, y);
      g.stroke();
    }
  }, [0.25, 0.6]);
  const m = new THREE.Mesh(geo, mat(0xffffff, { map: grain, roughness: 0.8 }));
  m.position.y = 0.02;
  return shade(m);
}

// A cast iron pan with a short handle pointing to +x. The cooking floor is at y 0.06.
export function pan(r = 1.25) {
  const g = new THREE.Group();
  const iron = mat(B.iron, { roughness: 0.42, metalness: 0.35, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.0], [r * 0.9, 0], [r * 0.98, 0.05], [r * 1.02, 0.24], [r * 0.97, 0.25], [r * 0.91, 0.08], [r * 0.86, 0.06], [0, 0.06]], 64), iron);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.2), iron);
  handle.position.set(r + 0.38, 0.2, 0);
  handle.rotation.z = 0.12;
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 8, 20), mat(0x1E1B1A, { roughness: 0.5 }));
  hole.rotation.x = Math.PI / 2;
  hole.position.set(r + 0.62, 0.24, 0);
  g.add(body, handle, hole);
  g.userData = { r, floor: 0.06 };
  return shade(g);
}

// A round metal burger press with a wooden knob.
export function press() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.07, 40), mat(0xB9B7B2, { roughness: 0.3, metalness: 0.7 }));
  disc.position.y = 0.035;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 16), mat(0xB9B7B2, { roughness: 0.3, metalness: 0.7 }));
  neck.position.y = 0.18;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), mat(0x8E5A32, { roughness: 0.5 }));
  knob.scale.set(1, 0.8, 1);
  knob.position.y = 0.34;
  g.add(disc, neck, knob);
  return shade(g);
}

// Mince that starts as a ball and is pressed into a patty. Colour is per vertex, so the side touching
// the pan can brown while the top is still raw.
const RAW = new THREE.Color(B.raw), COOKED = new THREE.Color(B.cooked);
export function patty() {
  // Poles on the sides, so the flat top has no pinched point.
  const geo = new THREE.SphereGeometry(1, 36, 24);
  geo.rotateZ(Math.PI / 2);
  const p = geo.attributes.position;
  const n = p.count;
  const ball = new Float32Array(n * 3), puck = new Float32Array(n * 3), noise = new Float32Array(n), wy = new Float32Array(n), rim = new Float32Array(n);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i);
    const lump = 1 + 0.05 * Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.z * 7);
    ball[i * 3] = v.x * 0.36 * lump; ball[i * 3 + 1] = v.y * 0.36 * lump; ball[i * 3 + 2] = v.z * 0.36 * lump;
    const r = Math.hypot(v.x, v.z);
    const k = r > 1e-6 ? Math.pow(r, 0.38) / r : 0;
    const y = Math.sign(v.y) * Math.pow(Math.abs(v.y), 0.45);
    const edge = 1 + 0.025 * Math.sin(Math.atan2(v.z, v.x) * 7);
    puck[i * 3] = v.x * k * 0.5 * edge; puck[i * 3 + 1] = y * 0.1; puck[i * 3 + 2] = v.z * k * 0.5 * edge;
    noise[i] = 0.86 + Math.random() * 0.24;
    const t = Math.min(1, Math.max(0, (v.y + 0.45) / 0.9));
    wy[i] = t * t * (3 - 2 * t);
    rim[i] = Math.pow(Math.min(1, r), 6);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.82 }));
  m.userData = { ball, puck, noise, wy, rim, flat: 0, lo: 0, hi: 0 };
  setFlat(m, 0);
  setCook(m, 0, 0);
  return shade(m);
}

export function setFlat(m, f) {
  const u = m.userData, a = m.geometry.attributes.position.array;
  u.flat = f;
  const e = f * f * (3 - 2 * f);
  for (let i = 0; i < a.length; i++) a[i] = u.ball[i] + (u.puck[i] - u.ball[i]) * e;
  m.geometry.attributes.position.needsUpdate = true;
  m.geometry.computeVertexNormals();
}
// Half height of the mince at a given flatness.
export const pattyHalf = (f) => { const e = f * f * (3 - 2 * f); return 0.36 + (0.1 - 0.36) * e; };

const tmp = new THREE.Color();
export function setCook(m, lo, hi) {
  const u = m.userData, col = m.geometry.attributes.color;
  u.lo = lo; u.hi = hi;
  for (let i = 0; i < col.count; i++) {
    const w = u.wy[i];
    // The edge of the raw side browns a little as heat creeps up from the pan.
    const c = Math.min(1, lo * (1 - w) + hi * w + 0.5 * u.rim[i] * (w * lo + (1 - w) * hi));
    tmp.copy(u.raw || RAW).lerp(u.cooked || COOKED, c).multiplyScalar(u.noise[i] * (1 - 0.16 * c * c * (((i * 7919) % 13) / 13)));
    col.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  col.needsUpdate = true;
  m.material.roughness = 0.82 - 0.3 * Math.min(lo, hi);
}

// Mince: beef, chicken or a veggie mix, each with its own raw and cooked colour.
export const MINCE = {
  beef: { name: 'Beef', raw: 0xD8837C, cooked: 0x6B3A22 },
  chicken: { name: 'Chicken', raw: 0xF0C2B0, cooked: 0xC98A4E },
  veggie: { name: 'Veggie', raw: 0x9C8A52, cooked: 0x5E4A2A }
};
export function setMince(m, kind) {
  const k = MINCE[kind] || MINCE.beef;
  m.userData.kind = kind;
  m.userData.raw = new THREE.Color(k.raw);
  m.userData.cooked = new THREE.Color(k.cooked);
  setCook(m, m.userData.lo, m.userData.hi);
}

// A square slice that droops over the patty edge as it melts.
export function cheese() {
  const geo = new THREE.BoxGeometry(0.84, 0.024, 0.84, 16, 1, 16);
  const base = geo.attributes.position.array.slice();
  const m = new THREE.Mesh(geo, mat(B.cheese, { roughness: 0.42 }));
  m.userData = { base, melt: 0 };
  return shade(m);
}
const CHEESE = new THREE.Color(B.cheese), MELTED = new THREE.Color(B.melted);
export function melt(m, t) {
  const { base } = m.userData, a = m.geometry.attributes.position.array;
  m.userData.melt = t;
  for (let i = 0; i < a.length; i += 3) {
    const x = base[i], y = base[i + 1], z = base[i + 2];
    const r = Math.hypot(x, z), ang = Math.atan2(z, x);
    const over = Math.max(0, r - 0.42);
    // Corners fold down over the patty edge and stay just outside it.
    const nr = r > 0.42 ? 0.42 + over * (1 - 0.35 * t) : r;
    const k = r > 1e-6 ? nr / r : 1;
    a[i] = x * k;
    a[i + 2] = z * k;
    a[i + 1] = y - t * (over * 0.6 + over * over * 2.4) * (1 + 0.3 * Math.sin(ang * 4 + 1)) + t * 0.012;
  }
  m.geometry.attributes.position.needsUpdate = true;
  m.geometry.computeVertexNormals();
  m.material.color.copy(CHEESE).lerp(MELTED, t);
}

// A ruffled lettuce leaf.
export function lettuce(seed = 0) {
  const geo = new THREE.RingGeometry(0.001, 0.6, 56, 6);
  geo.rotateX(-Math.PI / 2);
  const a = geo.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], z = a[i + 2];
    const r = Math.hypot(x, z), ang = Math.atan2(z, x);
    const s = 1 + 0.07 * Math.sin(ang * 5 + seed * 2) + 0.03 * Math.sin(ang * 13 + seed);
    a[i] = x * s; a[i + 2] = z * s;
    a[i + 1] = 0.045 * Math.sin(ang * 11 + seed * 3) * Math.pow(r / 0.6, 2) - 0.03 * Math.pow(r / 0.6, 3);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat(B.lettuce, { roughness: 0.55, side: THREE.DoubleSide }));
  return shade(m);
}

export function tomato() {
  const g = new THREE.Group();
  const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 40), mat(B.tomato, { roughness: 0.4 }));
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.31, 40), mat(B.tomatoIn, { roughness: 0.35 }));
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.041;
  g.add(slice, inner);
  return shade(g);
}

// A zigzag of sauce that can be drawn on bit by bit.
export function squiggle() {
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48, x = -0.34 + 0.68 * t;
    pts.push(V(x, 0.005 * Math.sin(t * 40), 0.24 * Math.sin(t * Math.PI * 5) * Math.sqrt(Math.max(0, 1 - (x / 0.42) ** 2))));
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.034, 8, false);
  const m = new THREE.Mesh(geo, mat(B.sauce, { roughness: 0.22 }));
  m.userData.grow = (t) => geo.setDrawRange(0, Math.floor((geo.index.count / 3) * Math.max(0, Math.min(1, t))) * 3);
  return shade(m);
}

// A layer of pickle slices.
export function pickles() {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.13, 0.13, 0.025, 20);
  const m = mat(0x7A9A3A, { roughness: 0.4 }), seeds = mat(0xC7D38A, { roughness: 0.5 });
  for (const [x, z] of [[-0.2, -0.1], [0.18, -0.16], [0.02, 0.2], [0.22, 0.14], [-0.16, 0.2]]) {
    const p = new THREE.Mesh(geo, m);
    p.position.set(x, 0.012, z);
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), seeds);
    c.rotation.x = -Math.PI / 2;
    c.position.set(x, 0.026, z);
    g.add(p, c);
  }
  return shade(g);
}

// A few rings of raw onion.
export function onion() {
  const g = new THREE.Group();
  const m = mat(0xF3EEF0, { roughness: 0.35 }), edge = mat(0xB98AAE, { roughness: 0.4 });
  for (const [r, x, z] of [[0.3, -0.05, 0.02], [0.2, 0.12, -0.08], [0.14, -0.14, 0.12]]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 6, 40), r > 0.25 ? edge : m);
    t.rotation.x = Math.PI / 2;
    t.scale.z = 0.6;
    t.position.set(x, 0.015, z);
    g.add(t);
  }
  return shade(g);
}

// Bun halves. Each has a crust and a cut face that toasts on the pan.
function sesame(g, n) {
  const geo = new THREE.SphereGeometry(0.022, 8, 6);
  const m = mat(B.sesame, { roughness: 0.5 });
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = 0.36 * Math.sqrt((i + 0.5) / n);
    const y = 0.43 * Math.sqrt(Math.max(0, 1 - (r / 0.54) ** 2)) + 0.004;
    const s = new THREE.Mesh(geo, m);
    s.scale.set(1.6, 0.6, 0.9);
    s.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    s.rotation.set(0.4 * Math.sin(a), a, 0.3);
    s.userData.seed = true;
    g.add(s);
  }
}

export function bunTop() {
  const g = new THREE.Group();
  const crust = new THREE.Mesh(lathe([[0, 0], [0.5, 0], [0.54, 0.05], [0.53, 0.14], [0.47, 0.26], [0.35, 0.36], [0.19, 0.42], [0, 0.44]]), mat(B.crust, { roughness: 0.5, side: THREE.DoubleSide }));
  const cut = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), mat(B.crumb, { roughness: 0.9 }));
  cut.rotation.x = Math.PI / 2;
  cut.position.y = 0.002;
  g.add(crust, cut);
  sesame(g, 16);
  g.userData = { cut, h: 0.44 };
  return shade(g);
}

export function bunBottom() {
  const g = new THREE.Group();
  const crust = new THREE.Mesh(lathe([[0, 0], [0.45, 0], [0.51, 0.04], [0.53, 0.14], [0.51, 0.2], [0.49, 0.2]]), mat(B.crust, { roughness: 0.55, side: THREE.DoubleSide }));
  const cut = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), mat(B.crumb, { roughness: 0.9 }));
  cut.rotation.x = -Math.PI / 2;
  cut.position.y = 0.2;
  g.add(crust, cut);
  g.userData = { cut, h: 0.2 };
  return shade(g);
}

const CRUMB = new THREE.Color(B.crumb), TOAST = new THREE.Color(B.toast);
export function toast(half, t) { half.userData.cut.material.color.copy(CRUMB).lerp(TOAST, t); half.userData.toast = t; }

// A cocktail pick with a little flag. The point is at y 0.
export function pick(color = C.red) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 1.45, 8), mat(0xE9D3A6, { roughness: 0.6 }));
  stick.position.y = 0.725;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.012), mat(color, { roughness: 0.5 }));
  flag.position.set(0.18, 1.3, 0);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), mat(C.gold, { roughness: 0.35, metalness: 0.2 }));
  bead.position.y = 1.46;
  g.add(stick, flag, bead);
  return shade(g);
}

// A squeezy sauce bottle; the nozzle tip is at y 1.0.
export function sauceBottle() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0], [0.2, 0], [0.23, 0.05], [0.23, 0.58], [0.19, 0.68], [0.11, 0.72], [0, 0.72]], 36), mat(B.sauce, { roughness: 0.3 }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 24), mat(0xFBF8F2, { roughness: 0.4 }));
  cap.position.y = 0.76;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 18), mat(0xFBF8F2, { roughness: 0.4 }));
  tip.position.y = 0.9;
  g.add(body, cap, tip);
  return shade(g);
}

// A paper cup of fries.
export function fries() {
  const g = new THREE.Group();
  const stripes = canvasTexture(256, 64, (c, w, h) => {
    c.fillStyle = '#C8281E'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#FBF3E4';
    for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 12, h);
  });
  const cup = new THREE.Mesh(lathe([[0, 0.01], [0.28, 0], [0.4, 0.72], [0.37, 0.72], [0.26, 0.04], [0, 0.04]], 40), mat(0xffffff, { map: stripes, roughness: 0.7, side: THREE.DoubleSide }));
  g.add(cup);
  const geo = new THREE.BoxGeometry(0.075, 0.75, 0.075);
  const m = mat(B.fry, { roughness: 0.55 });
  for (let i = 0; i < 18; i++) {
    const f = new THREE.Mesh(geo, m);
    const a = i * 2.39, r = 0.24 * Math.sqrt((i + 0.5) / 18);
    f.position.set(Math.cos(a) * r, 0.55 + (i % 3) * 0.06, Math.sin(a) * r);
    f.rotation.set(Math.sin(a) * 0.3 * r * 3, a, Math.cos(a) * 0.3 * r * 3);
    g.add(f);
  }
  return shade(g);
}

// A kraft takeaway box (open at the bottom, it goes over the food) and its string.
export function takeaway(w = 3.3, dp = 1.6, h = 2.0) {
  const g = new THREE.Group();
  const paper = canvasTexture(256, 256, (c, cw, ch) => {
    c.fillStyle = '#CFA675'; c.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? '120,80,40' : '255,240,210'}, ${0.06 + Math.random() * 0.08})`;
      c.fillRect(Math.random() * cw, Math.random() * ch, 1 + Math.random() * 3, 1);
    }
  }, [2, 2]);
  const m = mat(0xffffff, { map: paper, roughness: 0.9 });
  const t = 0.04;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, t, dp), m);
  top.position.y = h - t / 2;
  const front = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), m);
  front.position.set(0, h / 2, dp / 2 - t / 2);
  const back = front.clone(); back.position.z = -dp / 2 + t / 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, dp), m);
  left.position.set(-w / 2 + t / 2, h / 2, 0);
  const right = left.clone(); right.position.x = w / 2 - t / 2;
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), mat(0xffffff, {
    map: canvasTexture(256, 256, (c) => {
      c.fillStyle = '#FBF3E4'; c.beginPath(); c.arc(128, 128, 126, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#B5532A'; c.lineWidth = 8; c.beginPath(); c.arc(128, 128, 108, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#7A3A1A'; c.font = '600 54px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('For', 128, 100); c.fillText('you', 128, 158);
    }),
    roughness: 0.6
  }));
  sticker.position.set(-w * 0.3, h * 0.55, dp / 2 + 0.003);
  g.add(top, front, back, left, right, sticker);
  shade(g);

  const string = new THREE.Group();
  const sm = mat(C.red, { roughness: 0.45 });
  const e = 0.012;
  const bands = [
    [w + e * 2, e, 0.05, 0, h + e / 2, 0],
    [e, h, 0.05, -w / 2 - e / 2, h / 2, 0],
    [e, h, 0.05, w / 2 + e / 2, h / 2, 0],
    [0.05, e, dp + e * 2, 0, h + e / 2, 0],
    [0.05, h, e, 0, h / 2, dp / 2 + e / 2],
    [0.05, h, e, 0, h / 2, -dp / 2 - e / 2]
  ];
  for (const [bx, by, bz, x, y, z] of bands) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(bx, by, bz), sm);
    s.position.set(x, y, z);
    string.add(s);
  }
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 32), sm);
    bow.scale.set(1.3, 0.8, 1);
    bow.position.set(s * 0.26, h + 0.16, 0);
    bow.rotation.set(0, 0, s * 0.3);
    string.add(bow);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), sm);
  knot.position.y = h + 0.12;
  string.add(knot);
  shade(string);
  g.userData = { string, h };
  return g;
}

// A salt or pepper shaker with a holed steel cap.
export function shaker(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0], [0.15, 0], [0.17, 0.04], [0.16, 0.3], [0.13, 0.42], [0, 0.42]], 28), mat(color, { roughness: 0.35 }));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xC9C7C2, { roughness: 0.3, metalness: 0.6 }));
  cap.position.y = 0.41;
  g.add(body, cap);
  return shade(g);
}

// Seasoning specks that sit on a patty top; hidden by bites like sesame seeds.
export function speck(dark) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(dark ? 0.018 : 0.014, 6, 4), mat(dark ? 0x2A211C : 0xF7F4EE, { roughness: 0.7 }));
  m.scale.y = 0.5;
  m.userData.seed = true;
  return m;
}
