// Props and food for the tacos, built from simple shapes like the rest of the kitchen.
// A tortilla is about 1.2 units across; it lies flat on the pan and bends into a shell.
import * as THREE from 'three';
import { mat } from './models.js';

export const T = {
  raw: 0xF1E3B8,
  toasted: 0xE9BF78,
  iron: 0x34302E,
  clay: 0xD98552,
  clayDark: 0xBF6438,
  straw: 0xD6A45E,
  rawMeat: 0xD77F76,
  meat: 0x7A4124,
  onion: 0xF3EBD6,
  lettuce: 0x7DBA4C,
  lettuceDark: 0x5E9E38,
  cheese: 0xF2B33A,
  tomato: 0xD63A2A,
  avocado: 0x9CC456,
  peel: 0x4F9A2E,
  pulp: 0xC3DE6E,
  kraft: 0xC99A62,
  twine: 0xF3EADB
};

export const TORT_R = 0.6;

function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

const lathe = (pts, segs = 56) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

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

// ---------- Tortilla ----------
// A group with a thin flat disc (on the pan and in stacks) and a bendable sheet (the shell).
// The same material and canvas are shared by both, so toasting shows on either.
export function tortilla() {
  const g = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = mat(T.raw, { map: tex, roughness: 0.85, side: THREE.DoubleSide });
  const flat = new THREE.Mesh(new THREE.CylinderGeometry(TORT_R, TORT_R * 0.985, 0.035, 56), m);
  const geo = new THREE.RingGeometry(0.0001, TORT_R, 56, 12);
  geo.rotateX(-Math.PI / 2);
  const base = Float32Array.from(geo.attributes.position.array);
  const bent = new THREE.Mesh(geo, m);
  bent.visible = false;
  g.add(flat, bent);
  // Brown spots, each with the heat at which it shows up.
  const spots = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 50;
    spots.push({ x: 64 + Math.cos(a) * r, y: 64 + Math.sin(a) * r, r: 2.5 + Math.random() * 5, at: Math.random() * 0.85 });
  }
  g.userData = { flat, bent, base, mat: m, canvas, tex, spots, level: -1, fold: 0, h0: 0, h1: 0 };
  toast(g, 0);
  return shade(g);
}

const RAW = new THREE.Color(T.raw), TOASTED = new THREE.Color(T.toasted);

// 0 = raw and pale, 1 = warm with toasted spots.
export function toast(t, L) {
  const u = t.userData;
  u.mat.color.copy(RAW).lerp(TOASTED, L);
  const q = Math.round(L * 16);
  if (q === u.level) return;
  u.level = q;
  const g = u.canvas.getContext('2d');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(150, 110, 50, 0.18)';
  g.lineWidth = 3;
  g.beginPath(); g.arc(64, 64, 61, 0, Math.PI * 2); g.stroke();
  for (const s of u.spots) {
    const a = Math.min(0.62, (q / 16 - s.at) * 2.2);
    if (a <= 0) continue;
    g.fillStyle = `rgba(120, 62, 22, ${a})`;
    g.beginPath(); g.ellipse(s.x, s.y, s.r, s.r * 0.8, s.x, 0, Math.PI * 2); g.fill();
  }
  u.tex.needsUpdate = true;
}

// Past toasted: the tortilla darkens and the spots go black. 0 = just toasted, 1 = burnt.
const CHAR = new THREE.Color(0x3A2314);
export function char(t, x) {
  const u = t.userData;
  u.char = x;
  u.mat.color.copy(TOASTED).lerp(CHAR, x * 0.85);
  const q = Math.round(x * 12);
  if (q === u.charLevel) return;
  u.charLevel = q;
  u.level = -1;
  toast(t, 1);
  u.mat.color.copy(TOASTED).lerp(CHAR, x * 0.85);
  const g = u.canvas.getContext('2d');
  for (const s of u.spots) {
    g.fillStyle = `rgba(30, 14, 6, ${Math.min(0.9, x * 1.2)})`;
    g.beginPath(); g.ellipse(s.x, s.y, s.r * (1 + x), s.r * 0.8 * (1 + x), s.x, 0, Math.PI * 2); g.fill();
  }
  u.tex.needsUpdate = true;
}

// Bends the sheet around its middle line (along z): a round bottom, then straight sides.
// f = 0 is flat, f = 1 is a taco shell standing up.
export function fold(t, f) {
  const u = t.userData;
  u.fold = f;
  if (f <= 0.002) { u.flat.visible = true; u.bent.visible = false; return; }
  u.flat.visible = false;
  u.bent.visible = true;
  const beta = f * 0.42 * Math.PI, a = 0.23, rho = a / beta;
  const pos = u.bent.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = u.base[i * 3], z = u.base[i * 3 + 2];
    const s = Math.abs(x), sg = Math.sign(x);
    let nx, ny;
    if (s <= a) { const p = s / rho; nx = rho * Math.sin(p); ny = rho * (1 - Math.cos(p)); }
    else { nx = rho * Math.sin(beta) + (s - a) * Math.cos(beta); ny = rho * (1 - Math.cos(beta)) + (s - a) * Math.sin(beta); }
    pos.setXYZ(i, sg * nx, ny, z);
  }
  pos.needsUpdate = true;
  u.bent.geometry.computeVertexNormals();
  u.bent.geometry.computeBoundingSphere();
}

// An invisible box so a taco is easy to tap on a phone.
export function hitBox(w = 0.82, h = 0.8, dz = 1.3) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dz), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.y = h / 2;
  return m;
}

// ---------- Pans and dishes ----------
export function comal(r = 1.7) {
  const g = new THREE.Group();
  const iron = mat(T.iron, { roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.055], [r - 0.06, 0.055], [r - 0.02, 0.09], [r, 0.1], [r + 0.02, 0.07], [r - 0.04, 0.008], [0, 0.008]], 72), iron);
  // The seasoned cooking surface: dark iron with a soft sheen in rings.
  const top = new THREE.Mesh(new THREE.CircleGeometry(r - 0.06, 72), mat(0xffffff, {
    map: canvasTexture(256, 256, (c, w, h) => {
      const grad = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      grad.addColorStop(0, '#4A433E'); grad.addColorStop(0.7, '#3A3431'); grad.addColorStop(1, '#2C2826');
      c.fillStyle = grad; c.fillRect(0, 0, w, h);
      for (let q = 8; q < 128; q += 5 + Math.random() * 6) {
        c.strokeStyle = `rgba(255, 235, 210, ${0.02 + Math.random() * 0.03})`;
        c.lineWidth = 1 + Math.random() * 2;
        c.beginPath(); c.arc(w / 2, h / 2, q, 0, Math.PI * 2); c.stroke();
      }
    }),
    roughness: 0.45, metalness: 0.3
  }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.057;
  g.add(body, top);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 24, Math.PI), iron);
    h.rotation.set(-Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    h.position.set(s * (r - 0.01), 0.07, 0);
    g.add(h);
  }
  g.userData.r = r;
  return shade(g);
}

export function skillet(r = 1.15) {
  const g = new THREE.Group();
  const iron = mat(T.iron, { roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.04], [r - 0.12, 0.04], [r - 0.02, 0.12], [r, 0.3], [r + 0.04, 0.32], [r + 0.05, 0.29], [r + 0.02, 0.1], [r - 0.12, 0.008], [0, 0.008]], 64), iron);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.0, 16), iron);
  handle.rotation.z = Math.PI / 2 - 0.18;
  handle.position.set(r + 0.5, 0.32, 0);
  g.add(body, handle);
  g.userData.r = r;
  return shade(g);
}

// Minced beef and onion in the skillet. They start pink and chunky, and brown as you stir.
export function mince(r = 0.9) {
  const g = new THREE.Group();
  const meatMat = mat(T.rawMeat, { roughness: 0.85 });
  const onionMat = mat(T.onion, { roughness: 0.5 });
  const bits = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(0.075, 0);
  for (let i = 0; i < 150; i++) {
    const onion = i % 6 === 0;
    const m = new THREE.Mesh(onion ? new THREE.BoxGeometry(0.09, 0.05, 0.09) : geo, onion ? onionMat : meatMat);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
    m.position.set(Math.cos(a) * d, 0.08 + Math.random() * 0.1, Math.sin(a) * d);
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.userData.big = onion ? 0.9 : 1 + Math.random() * 0.8;
    m.scale.setScalar(m.userData.big);
    bits.add(m);
  }
  g.add(bits);
  g.userData = { bits, meatMat, onionMat };
  return shade(g);
}

const MEAT_RAW = new THREE.Color(T.rawMeat), MEAT = new THREE.Color(T.meat), ONION_GOLD = new THREE.Color(0xE2B872), ONION = new THREE.Color(T.onion);
export function cookMince(g, t) {
  const { bits, meatMat, onionMat } = g.userData;
  meatMat.color.copy(MEAT_RAW).lerp(MEAT, t);
  onionMat.color.copy(ONION).lerp(ONION_GOLD, t);
  bits.children.forEach((b) => b.scale.setScalar(b.userData.big * (1 - 0.42 * t) + 0.25 * t));
}

export function spoon() {
  const g = new THREE.Group();
  const wood = mat(0xC08A52, { roughness: 0.6 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12), wood);
  head.scale.set(1, 0.3, 0.75);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.3, 12), wood);
  handle.rotation.z = Math.PI / 2 - 0.55;
  handle.position.set(0.6, 0.36, 0);
  g.add(head, handle);
  return shade(g);
}

// A straw basket with a checked cloth, to keep the warm tortillas in.
export function warmer(r = 0.78) {
  const g = new THREE.Group();
  const straw = canvasTexture(256, 64, (c, w, h) => {
    c.fillStyle = '#DCAE6A'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 16) {
      c.fillStyle = (x / 16 + y / 8) % 2 ? 'rgba(130,85,35,0.22)' : 'rgba(255,240,210,0.25)';
      c.fillRect(x, y, 16, 8);
    }
  }, [4, 1]);
  const basket = new THREE.Mesh(lathe([[0, 0.02], [r * 0.85, 0.02], [r * 0.95, 0.1], [r, 0.3], [r * 0.96, 0.31], [r * 0.88, 0.12], [0, 0.07]], 48), mat(0xffffff, { map: straw, roughness: 0.85, side: THREE.DoubleSide }));
  const checks = canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#FBF5EA'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(200,40,30,0.55)';
    for (let i = 0; i < 8; i += 2) { c.fillRect(i * 16, 0, 16, h); c.fillRect(0, i * 16, w, 16); }
  }, [3, 3]);
  const geo = new THREE.RingGeometry(0.001, r * 1.18, 48, 10);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), a = Math.atan2(z, x);
    let y = 0.09 + Math.pow(Math.min(1, d / (r * 0.95)), 3) * 0.24;
    if (d > r * 0.95) y = 0.33 - (d - r * 0.95) * 1.6 + Math.sin(a * 6) * 0.03;
    p.setY(i, y);
  }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, mat(0xffffff, { map: checks, roughness: 0.9, side: THREE.DoubleSide }));
  g.add(basket, cloth);
  return shade(g);
}

// The stand that holds four shells upright: a clay slab with round ridges between the slots.
export const SLOT_X = [-1.35, -0.45, 0.45, 1.35];
export function holder() {
  const g = new THREE.Group();
  const clay = mat(T.clay, { roughness: 0.7 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.1, 1.3), mat(T.clayDark, { roughness: 0.75 }));
  slab.position.y = 0.05;
  g.add(slab);
  for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.3, 24, 1, false, Math.PI / 2, Math.PI), clay);
    ridge.rotation.x = Math.PI / 2;
    ridge.position.set(x, 0.1, 0);
    g.add(ridge);
    for (const z of [-0.65, 0.65]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mat(0xF4E2C4, { roughness: 0.5 }));
      dot.position.set(x, 0.17, z);
      g.add(dot);
    }
  }
  return shade(g);
}

export function smallBowl(r = 0.46) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [r * 0.55, 0], [r * 0.62, 0.04], [r * 0.92, 0.18], [r, 0.3], [r * 0.93, 0.31], [r * 0.85, 0.2], [r * 0.55, 0.08], [0, 0.07]], 40),
    mat(0xFBF6EC, { roughness: 0.3, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.965, 0.018, 8, 48), mat(T.clay, { roughness: 0.5 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.305;
  g.add(body, rim);
  return shade(g);
}

// ---------- Fillings and toppings ----------
// What can go in the pan: raw colour, cooked colour, and the shape of a bit.
export const FILLS = {
  beef: { name: 'Beef mince', raw: 0xD77F76, cooked: 0x7A4124 },
  chicken: { name: 'Chicken', raw: 0xF2CDBE, cooked: 0xD9A35E },
  pork: { name: 'Al pastor', raw: 0xE8977F, cooked: 0xB4502A },
  beans: { name: 'Black beans', raw: 0x4A2E2A, cooked: 0x2E1B19 },
  mushroom: { name: 'Mushrooms', raw: 0xDCCFB8, cooked: 0x8C6B48 },
  peppers: { name: 'Peppers', raw: 0xD93A2A, cooked: 0xB8301F, alt: [0x4F9A2E, 0x3E7F22] },
  onion: { name: 'Onion', raw: 0xF3EBD6, cooked: 0xE2B872 }
};
const geos = {};
function bitGeo(kind) {
  if (geos[kind]) return geos[kind];
  let g;
  if (kind === 'beef') g = new THREE.IcosahedronGeometry(0.075, 0);
  else if (kind === 'chicken') g = new THREE.BoxGeometry(0.13, 0.07, 0.09);
  else if (kind === 'pork') g = new THREE.BoxGeometry(0.11, 0.05, 0.11);
  else if (kind === 'beans') { g = new THREE.SphereGeometry(0.05, 8, 6); g.scale(1.4, 0.8, 1); }
  else if (kind === 'mushroom') g = new THREE.CylinderGeometry(0.08, 0.08, 0.035, 12, 1, false, 0, Math.PI);
  else if (kind === 'peppers') g = new THREE.BoxGeometry(0.2, 0.025, 0.045);
  else g = new THREE.BoxGeometry(0.09, 0.05, 0.09);
  return (geos[kind] = g);
}

// A set of materials for one pan of filling: one per kind (peppers get a green one too), so the
// whole pan cooks and browns together.
export function panMats() {
  const m = {};
  for (const [k, f] of Object.entries(FILLS)) {
    m[k] = mat(f.raw, { roughness: k === 'peppers' ? 0.4 : 0.8 });
    if (f.alt) m[k + '2'] = mat(f.alt[0], { roughness: 0.4 });
  }
  return m;
}
// 0 = raw, 1 = cooked.
export function cookMats(m, t) {
  for (const [k, f] of Object.entries(FILLS)) {
    m[k].color.setHex(f.raw).lerp(new THREE.Color(f.cooked), t);
    if (f.alt) m[k + '2'].color.setHex(f.alt[0]).lerp(new THREE.Color(f.alt[1]), t);
  }
}
// Past cooked: everything goes dark. 0 = cooked, 1 = burnt.
const BURNT = new THREE.Color(0x24150C);
export function charMats(m, x) {
  for (const [k, f] of Object.entries(FILLS)) {
    m[k].color.setHex(f.cooked).lerp(BURNT, x * 0.85);
    if (f.alt) m[k + '2'].color.setHex(f.alt[1]).lerp(BURNT, x * 0.85);
  }
}

export function bit(kind, mats, i = 0) {
  const alt = FILLS[kind].alt && i % 2;
  const m = new THREE.Mesh(bitGeo(kind), mats[alt ? kind + '2' : kind]);
  m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
  m.userData.big = kind === 'beef' ? 1 + Math.random() * 0.6 : 1;
  m.scale.setScalar(m.userData.big);
  m.castShadow = true;
  return m;
}

// A raw handful, for the ingredient chips.
export function handful(kind) {
  const g = new THREE.Group();
  const mats = panMats();
  for (let i = 0; i < 9; i++) {
    const b = bit(kind, mats, i);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.22;
    b.position.set(Math.cos(a) * d, 0.05 + Math.random() * 0.08, Math.sin(a) * d);
    g.add(b);
  }
  return g;
}

// Filling inside a shell (the shell's spine is at y = 0), or on a flat tortilla. mix is a list
// of kinds (one per handful, repeats allowed), char 0..1 how dark it went in the pan.
const mixColor = (mix, char = 0, cooked = true) => {
  const c = new THREE.Color(0, 0, 0);
  for (const k of mix) c.add(new THREE.Color(cooked ? FILLS[k].cooked : FILLS[k].raw));
  c.multiplyScalar(1 / mix.length);
  return c.lerp(BURNT, char * 0.85);
};
export function filling(mix = ['beef', 'beef', 'onion'], char = 0) {
  const g = new THREE.Group();
  const mats = panMats();
  charMats(mats, char);
  const meat = mat(mixColor(mix, char).getHex(), { roughness: 0.85 });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 10), meat);
  g.add(mound);
  const bits = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const kind = mix[i % mix.length];
    const b = bit(kind, mats, i);
    b.scale.multiplyScalar(0.7);
    b.userData.u = [(Math.random() - 0.5), Math.random(), (Math.random() - 0.5)];
    bits.add(b);
  }
  g.add(bits);
  g.userData = { mound, bits, amount: 1, fold: 1 };
  setFill(g, 1, 1);
  return shade(g);
}
// amount: 0.25 a spoonful, 0.5 to 0.8 a good taco, past 1 overfilled. fold: 0 flat, 1 in a shell.
export function setFill(g, amount, fold) {
  const u = g.userData;
  u.amount = amount;
  u.fold = fold;
  g.visible = amount > 0.01;
  const s = 0.55 + 0.55 * Math.min(1.8, amount);
  const lerp = (a, b) => a + (b - a) * fold;
  u.mound.scale.set(lerp(1.3, 0.62) * s, lerp(0.35, 0.55) * s, lerp(1.6, 2.0) * Math.min(s, 1.25));
  u.mound.position.y = lerp(0.035, 0.2 + 0.04 * Math.max(0, amount - 1));
  for (const b of u.bits.children) {
    const [x, y, z] = b.userData.u;
    b.position.set(x * lerp(0.5, 0.2) * s, lerp(0.07, 0.26) * (0.8 + 0.4 * s) + y * 0.06, z * lerp(0.55, 0.7) * Math.min(s, 1.25));
  }
}

export function shred(kind) {
  const lettuce = kind === 'lettuce';
  const m = new THREE.Mesh(
    lettuce ? new THREE.BoxGeometry(0.17, 0.018, 0.05) : new THREE.BoxGeometry(0.15, 0.024, 0.035),
    mat(lettuce ? (Math.random() < 0.5 ? T.lettuce : T.lettuceDark) : T.cheese, { roughness: lettuce ? 0.55 : 0.7 }));
  m.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * Math.PI, (Math.random() - 0.5) * 0.6);
  return shade(m);
}

export function dice(kind) {
  const s = kind === 'tomato' ? 0.085 : 0.08;
  const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat(kind === 'tomato' ? T.tomato : T.avocado, { roughness: kind === 'tomato' ? 0.35 : 0.55 }));
  m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
  return shade(m);
}

// The other toppings: onion, coriander, jalapeño rings and sour cream.
export const TOPS = {
  lettuce: { name: 'Lettuce', swatch: '#7DBA4C' },
  cheese: { name: 'Cheese', swatch: '#F2B33A' },
  tomato: { name: 'Tomato', swatch: '#D63A2A' },
  avocado: { name: 'Avocado', swatch: '#9CC456' },
  onion: { name: 'Red onion', swatch: '#B8517A' },
  coriander: { name: 'Coriander', swatch: '#3F8A2E' },
  jalapeno: { name: 'Jalapeño', swatch: '#4E9A35' },
  cream: { name: 'Sour cream', swatch: '#F7F3EA' }
};
export function topping(kind) {
  if (kind === 'lettuce' || kind === 'cheese') return shred(kind);
  if (kind === 'tomato' || kind === 'avocado') return dice(kind);
  let m;
  if (kind === 'onion') m = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14, Math.PI), mat(0xB8517A, { roughness: 0.4 }));
  else if (kind === 'coriander') { m = new THREE.Mesh(new THREE.CircleGeometry(0.05, 6), mat(0x3F8A2E, { roughness: 0.5, side: THREE.DoubleSide })); m.scale.set(1, 0.8, 1); }
  else if (kind === 'jalapeno') m = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.018, 6, 14), mat(0x4E9A35, { roughness: 0.35 }));
  else { m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), mat(0xF7F3EA, { roughness: 0.3 })); m.scale.set(1.2, 0.45, 1); }
  m.rotation.set((Math.random() - 0.5) * 1.2 - (kind === 'coriander' ? Math.PI / 2 : 0), Math.random() * Math.PI, (Math.random() - 0.5) * 0.6);
  return shade(m);
}
// A pinch of one topping, for the chips.
export function pinch(kind) {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const p = topping(kind);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.15;
    p.position.set(Math.cos(a) * d, 0.03 + Math.random() * 0.05, Math.sin(a) * d);
    p.scale.multiplyScalar(1.4);
    g.add(p);
  }
  return g;
}

// A little pool of lime juice or drips on the table.
export function pool(color = 0xD9EBA8, opacity = 0.7) {
  const geo = new THREE.CircleGeometry(1, 20);
  const p = geo.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + Math.sin(a * 3) * 0.15;
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(color, { roughness: 0.1, transparent: true, opacity }));
  m.receiveShadow = true;
  return m;
}

// What sits in each topping bowl.
export function bowlFill(kind) {
  const g = new THREE.Group();
  for (let i = 0; i < 22; i++) {
    const p = kind === 'lettuce' || kind === 'cheese' ? shred(kind) : dice(kind);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.3;
    p.position.set(Math.cos(a) * d, 0.2 + Math.random() * 0.08 - d * 0.15, Math.sin(a) * d);
    if (p.geometry.parameters.width > 0.1) p.scale.setScalar(1.2);
    g.add(p);
  }
  return g;
}

// ---------- Lime ----------
const limeTex = () => canvasTexture(128, 128, (c, w, h) => {
  c.fillStyle = '#C3DE6E'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(255,255,240,0.85)'; c.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI;
    c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 60, 64 - Math.sin(a) * 60); c.stroke();
  }
  c.lineWidth = 6; c.strokeStyle = 'rgba(250,252,235,0.95)';
  c.beginPath(); c.arc(64, 64, 58, -Math.PI / 2, Math.PI / 2, true); c.stroke();
});

// A wedge cut from a lime, lying peel down. Its long side runs along x.
export function limeWedge(r = 0.3) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  const phi0 = -0.75, phiL = 1.5;
  const peel = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16, phi0, phiL), mat(T.peel, { roughness: 0.45, side: THREE.DoubleSide }));
  inner.add(peel);
  const pulpMat = mat(0xffffff, { map: limeTex(), roughness: 0.3, side: THREE.DoubleSide });
  for (const phi of [phi0, phi0 + phiL]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.99, 20, -Math.PI / 2, Math.PI), pulpMat);
    face.rotation.y = Math.PI + phi;
    inner.add(face);
  }
  inner.scale.set(1, 1.3, 1);
  inner.rotation.z = Math.PI / 2;
  inner.position.y = r * 0.92;
  g.add(inner);
  g.userData.inner = inner;
  return shade(g);
}

export function drop() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), mat(0xEAF6C4, { roughness: 0.1, transparent: true, opacity: 0.85 }));
  m.scale.set(1, 1.4, 1);
  return m;
}

export function smallPlate(r = 0.62) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.02], [r * 0.6, 0], [r * 0.66, 0.04], [r, 0.1], [r * 0.97, 0.115], [r * 0.64, 0.065], [0, 0.06]], 48), mat(0xFBF6EC, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.93, 0.012, 8, 56), mat(T.clay, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.11;
  g.add(body, rim);
  return shade(g);
}

// ---------- Gift box ----------
export const BOX = { w: 4.3, h: 1.0, d: 1.6 };

const kraftTex = () => canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#D2A46C'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = Math.random() < 0.5 ? 'rgba(120,80,35,0.12)' : 'rgba(255,240,210,0.14)';
    c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1);
  }
}, [2, 1]);

// A kraft paper box, open at the bottom, with a little round sticker on the front.
export function giftBox() {
  const g = new THREE.Group();
  const { w, h, d } = BOX;
  const paper = mat(0xffffff, { map: kraftTex(), roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paper);
  body.position.y = h / 2;
  const lidRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.18, d + 0.06), paper);
  lidRim.position.y = h - 0.08;
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), mat(T.clay, { roughness: 0.5 }));
  sticker.position.set(-1.35, h * 0.45, d / 2 + 0.005);
  const leaf = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.12, 32), mat(0xF4E2C4, { roughness: 0.5 }));
  leaf.position.set(-1.35, h * 0.45, d / 2 + 0.01);
  g.add(body, lidRim, sticker, leaf);
  return shade(g);
}

// Twine twice around the box (once each way) with a bow on top.
export function twine() {
  const g = new THREE.Group();
  const m = mat(T.twine, { roughness: 0.7 });
  const { w, h, d } = BOX;
  const e = 0.035;
  const loop = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([a, b, c]) => new THREE.Vector3(a, b, c)), true, 'catmullrom', 0.02);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.022, 6, true), m);
  };
  const W = w / 2 + e, D = d / 2 + e, H = h + e;
  g.add(loop([[-W, 0.02, 0], [-W, H, 0], [W, H, 0], [W, 0.02, 0]]));
  g.add(loop([[0, 0.02, -D], [0, H, -D], [0, H, D], [0, 0.02, D]]));
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 28), m);
    bow.scale.set(1.35, 0.75, 1);
    bow.position.set(s * 0.22, H + 0.13, 0);
    bow.rotation.set(0, 0, s * 0.35);
    g.add(bow);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), m);
    tail.rotation.set(Math.PI / 2 - 0.15, 0, s * 0.5);
    tail.position.set(s * 0.12, H + 0.02, 0.2);
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), m);
  knot.position.y = H + 0.08;
  g.add(knot);
  return shade(g);
}
