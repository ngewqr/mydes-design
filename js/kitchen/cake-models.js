// Props and food for the birthday cake, built from simple shapes like models.js.
// The cake is about 2.3 units across; its sponge stands 0.72 tall before the icing.
import * as THREE from 'three';
import { C, mat } from './models.js';

export const R = 1.15;          // sponge radius
export const H = 0.72;          // sponge height
export const RF = R + 0.035;    // icing radius
export const TOP = H + 0.04;    // icing top, in cake space

export const K = {
  flour: 0xF6F0E4,
  batter: 0xF4D67C,
  baked: 0xD99A4C,
  crumb: 0xF3D597,
  jam: 0xD9536F,
  cream: 0xFFF6EC,
  icing: 0xF5B5C4,
  icingCss: '#F5B5C4',
  icingDark: '#EEA9BA',
  icingLight: '#FBD7E0',
  tin: 0xC9CDD1,
  mint: 0x9FD4C6,
  box: 0xFBF3E6
};
// Icing flavours the cook can pick, as canvas colours (base, rim, swirl) and a colour for 3D parts.
export const ICINGS = {
  pink: { css: '#F5B5C4', dark: '#EEA9BA', light: '#FBD7E0', hex: 0xF5B5C4 },
  choc: { css: '#7A4429', dark: '#663620', light: '#9A6040', hex: 0x7A4429 },
  vanilla: { css: '#FFF1D6', dark: '#F1DFBC', light: '#FFFFFF', hex: 0xFFF1D6 },
  mint: { css: '#BFE6D3', dark: '#A8D8C2', light: '#E4F6EC', hex: 0xBFE6D3 }
};
export const SPONGES = { baked: 0xD99A4C, crumb: 0xF3D597, choc: 0x6B3A22, chocCrumb: 0x7A4A2E, burnt: 0x2E1A0E };
const SPRINKLES = [0xF2C230, 0x4C9BE8, 0xFFFFFF, 0x6CC287, 0xF08A3C, 0xE8507A, 0x9C7BE0];
const CANDLES = [0xF08AA4, 0x6FB3E8, 0xF4CB4A, 0x7ECDB0, 0xB79BE8];

function shade(obj, cast = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } });
  return obj;
}
const lathe = (pts, segs = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

export function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.userData = { c, g };
  return t;
}

// ---------- Mixing ----------

// Soft butter in the bowl to start; the cook adds flour, sugar, eggs and cocoa, and stirring turns
// the heap into smooth batter.
export function batter(r = 0.78) {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 18), mat(0xF7E3A0, { roughness: 0.85 }));
  mound.scale.set(0.5, 0.12, 0.5);
  mound.position.y = 0.2;
  g.add(mound);
  const bits = new THREE.Group();
  // Butter cubes.
  const cube = new THREE.BoxGeometry(0.16, 0.12, 0.16);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + 0.4, d = 0.32;
    const m = new THREE.Mesh(cube, mat(0xF7E3A0, { roughness: 0.5 }));
    m.position.set(Math.cos(a) * d, 0.28, Math.sin(a) * d);
    m.rotation.y = a;
    m.userData.home = m.position.clone();
    bits.add(m);
  }
  g.add(bits);
  g.userData = { mound, bits };
  return shade(g);
}

// Something the cook drops in the bowl: an egg yolk, a spoon of sugar, a scoop of flour or cocoa.
const lumpGeo = new THREE.IcosahedronGeometry(0.09, 1);
export function addIn(kind) {
  if (kind === 'egg') {
    const y = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 12), mat(0xF2A93B, { roughness: 0.3 }));
    y.scale.set(1, 0.6, 1);
    return shade(y);
  }
  const col = { sugar: 0xFFFFFF, flour: K.flour, cocoa: 0x5A321C }[kind];
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(lumpGeo, mat(col, { roughness: kind === 'sugar' ? 0.3 : 0.9 }));
    m.position.set((Math.random() - 0.5) * 0.25, Math.random() * 0.05, (Math.random() - 0.5) * 0.25);
    m.scale.setScalar(0.6 + Math.random() * 0.7);
    g.add(m);
  }
  return shade(g);
}

export function spoon() {
  const g = new THREE.Group();
  const wood = mat(0xC99A5E, { roughness: 0.55 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12), wood);
  head.scale.set(1, 0.32, 0.7);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.2, 12), wood);
  handle.position.set(0.3, 0.5, 0);
  handle.rotation.z = -0.55;
  g.add(head, handle);
  return shade(g);
}

// ---------- Tin and oven ----------

export function tin() {
  const r = R + 0.04;
  const m = new THREE.Mesh(lathe([[0, 0], [r, 0], [r + 0.01, 0.6], [r + 0.08, 0.62], [r + 0.08, 0.65], [r - 0.01, 0.65], [r - 0.02, 0.04], [0, 0.04]]),
    mat(K.tin, { roughness: 0.32, metalness: 0.35, side: THREE.DoubleSide }));
  return shade(m);
}

// The cake itself: just the sponge for now. Icing, sprinkles and candles are added later.
export function cake() {
  const g = new THREE.Group();
  const sponge = new THREE.Mesh(lathe([[0, 0], [R, 0], [R, H - 0.07], [R - 0.07, H], [0, H]]), mat(K.batter, { roughness: 0.7 }));
  sponge.scale.y = 0.001;
  sponge.visible = false;
  g.add(sponge);
  g.userData = { sponge };
  return shade(g);
}

// Reshapes the sponge's top: bump > 0 domes it, bump < 0 sinks the middle.
export function shapeSponge(sponge, bump) {
  const pts = [[0, 0], [R, 0], [R, H - 0.07]];
  for (let i = 0; i <= 8; i++) {
    const r = (R - 0.07) * (1 - i / 8);
    pts.push([r, H + bump * (1 - (r / R) ** 2)]);
  }
  sponge.geometry.dispose();
  sponge.geometry = lathe(pts);
}

// Batter that rose over the rim of the tin: a puffy ring round the top edge.
export function spill() {
  const m = new THREE.Mesh(new THREE.TorusGeometry(R + 0.04, 0.1, 12, 64), mat(K.batter, { roughness: 0.75 }));
  m.rotation.x = Math.PI / 2;
  m.scale.setScalar(0.001);
  return shade(m);
}

// A jagged crack across the top of a sponge that rose too fast.
export function crack(len = 1.5) {
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(-len / 2 + (len * i) / 10, 0, (i % 2 ? 1 : -1) * (0.03 + Math.random() * 0.04)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.028, 6), mat(0x5A3418, { roughness: 0.9 }));
  m.scale.y = 0.4;
  return shade(m, false);
}

// Icing running down the side of the cake, ending in a drop; and a pool of it on the plate.
export function icingDrip(color, len) {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.45 });
  const run = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, len, 4, 10), m);
  run.position.y = -len / 2;
  run.scale.z = 0.5;
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), m);
  drop.position.y = -len - 0.03;
  drop.scale.set(1, 1.1, 0.6);
  g.add(run, drop);
  return shade(g);
}

export function icingPool(color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(RF - 0.05, RF + 0.3, 64, 1), mat(color, { roughness: 0.4, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

// Writes a crack across the icing's top canvas, where a cracked sponge shows through.
export function crackLine(tex, seed = 1) {
  const { g } = tex.userData;
  g.strokeStyle = 'rgba(90, 50, 25, 0.85)';
  g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i <= 12; i++) g.lineTo(40 + i * 15, 128 + (i % 2 ? 1 : -1) * (5 + ((i * 7 + seed) % 6)));
  g.stroke();
  tex.needsUpdate = true;
}

const glass = () => mat(0xE4F2F4, { transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });

// A countertop glass oven: you can watch the cake rise through the bowl and the lid window.
export function oven() {
  const g = new THREE.Group();
  const bowlMesh = new THREE.Mesh(lathe([[1.42, 0], [1.56, 0.1], [1.62, 1.12], [1.62, 1.18]], 72), glass());
  bowlMesh.renderOrder = 2;
  const rimMat = mat(0xF2EADF, { roughness: 0.5 });
  const foot = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.07, 10, 72), mat(0x8A7E74, { roughness: 0.5 }));
  foot.rotation.x = Math.PI / 2;
  foot.position.y = 0.05;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.04, 10, 72), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.18;
  const light = new THREE.PointLight(0xFF9A4A, 0, 4, 1.5);
  light.position.y = 0.95;
  g.add(bowlMesh, foot, rim, light);
  g.userData = { light };
  shade(g, false);
  return g;
}

export function ovenLid() {
  const g = new THREE.Group();
  const shell = mat(K.mint, { roughness: 0.45 });
  const ring = new THREE.Mesh(lathe([[1.28, 0.02], [1.7, 0], [1.72, 0.12], [1.62, 0.22], [1.3, 0.24], [1.26, 0.18]], 72), shell);
  const window = new THREE.Mesh(new THREE.CircleGeometry(1.29, 48), glass());
  window.rotation.x = -Math.PI / 2;
  window.position.y = 0.2;
  window.renderOrder = 2;
  const coilMat = mat(0x6B3A24, { roughness: 0.4, emissive: new THREE.Color(0xFF3A0A), emissiveIntensity: 0 });
  const coil = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 10, 64), coilMat);
  coil.rotation.x = Math.PI / 2;
  coil.position.y = 0.02;
  const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 10, 48), coilMat);
  coil2.rotation.x = Math.PI / 2;
  coil2.position.y = 0.02;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 10, 24, Math.PI), mat(0xF2EADF, { roughness: 0.4 }));
  handle.position.set(1.49, 0.24, 0);
  handle.rotation.y = Math.PI / 2;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 20), mat(C.red, { roughness: 0.4 }));
  knob.position.set(-1.49, 0.26, 0.2);
  g.add(ring, window, coil, coil2, handle, knob);
  g.userData = { coil: coilMat };
  return shade(g, true);
}

// ---------- Icing ----------

// A painted surface: what you drag over gets iced. Alpha-tested, so unpainted parts are see-through.
function paintable(w, h) {
  const t = canvasTexture(w, h, () => {});
  return mat(0xffffff, { map: t, alphaTest: 0.5, roughness: 0.5, side: THREE.DoubleSide });
}

// The icing over a sponge of height top (cake space); bump raises (dome) or sinks (dip) the middle.
export function icing(top0 = TOP, bump = 0) {
  const g = new THREE.Group();
  const geo = new THREE.CircleGeometry(RF, 64, 0, Math.PI * 2);
  if (bump) {
    // Rebuild as rings, so the middle can rise or sink.
    const ring = new THREE.RingGeometry(0.001, RF, 64, 8);
    const pos = ring.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      pos.setZ(i, bump * (1 - (r / RF) ** 2));
    }
    ring.computeVertexNormals();
    geo.copy(ring);
  }
  const top = new THREE.Mesh(geo, paintable(256, 256));
  top.rotation.x = -Math.PI / 2;
  top.position.y = top0;
  const side = new THREE.Mesh(new THREE.CylinderGeometry(RF, RF, top0, 72, 1, true), paintable(512, 64));
  side.position.y = top0 / 2;
  g.add(top, side);
  g.userData = { top, side };
  return shade(g);
}

// A dab of icing at a point on the canvas: a darker rim under a pale swirl, so blobs read as soft cream.
export function dab(tex, x, y, r, col = ICINGS.pink) {
  const { g } = tex.userData;
  g.fillStyle = col.dark;
  g.beginPath(); g.arc(x, y, r * 1.08, 0, Math.PI * 2); g.fill();
  g.fillStyle = col.css;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = col.light;
  g.lineWidth = Math.max(1.5, r * 0.12);
  g.beginPath(); g.arc(x - r * 0.15, y - r * 0.1, r * 0.55, 3.6, 5.6); g.stroke();
  tex.needsUpdate = true;
}

// A side band, full height, wavy at the top.
export function band(tex, x, w, col = ICINGS.pink) {
  const { g, c } = tex.userData;
  for (const ox of [0, -c.width, c.width]) {
    g.fillStyle = col.css;
    g.fillRect(x + ox - w, 0, w * 2, c.height);
    g.strokeStyle = col.light;
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + ox - w * 0.6, c.height * 0.3); g.quadraticCurveTo(x + ox, c.height * 0.15, x + ox + w * 0.6, c.height * 0.35); g.stroke();
  }
  tex.needsUpdate = true;
}

// A piped swirl for the border on top.
export function rosette(color = K.icing) {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.45 });
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10), m);
  base.scale.set(1, 0.65, 1);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 12), m);
  top.position.y = 0.1;
  g.add(base, top);
  return shade(g);
}

export function pipingBag() {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 20, 1, false), mat(0xFFFFFF, { roughness: 0.6, transparent: true, opacity: 0.92 }));
  bag.rotation.x = Math.PI;
  bag.position.y = 0.4;
  const fill = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 20), mat(K.icing, { roughness: 0.5 }));
  fill.rotation.x = Math.PI;
  fill.position.y = 0.42;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 8), mat(0xC9CDD1, { metalness: 0.4, roughness: 0.3 }));
  tip.rotation.x = Math.PI;
  tip.position.y = 0.02;
  const twist = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), mat(0xFFFFFF, { roughness: 0.6 }));
  twist.position.y = 0.86;
  g.add(fill, bag, tip, twist);
  return shade(g);
}

// ---------- Sprinkles and candles ----------

const sprinkleGeo = new THREE.CapsuleGeometry(0.022, 0.07, 3, 6);
const sprinkleMats = SPRINKLES.map((c) => mat(c, { roughness: 0.4 }));
export function sprinkle(i) {
  const m = new THREE.Mesh(sprinkleGeo, sprinkleMats[i % sprinkleMats.length]);
  m.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI * 2);
  m.castShadow = false;
  return m;
}

export function shaker() {
  const g = new THREE.Group();
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 20), mat(0xE9F3F4, { transparent: true, opacity: 0.55, roughness: 0.1 }));
  const inside = new THREE.Group();
  for (let i = 0; i < 24; i++) {
    const s = sprinkle(i);
    s.scale.setScalar(1.3);
    s.position.set((Math.random() - 0.5) * 0.26, -0.22 + Math.random() * 0.2, (Math.random() - 0.5) * 0.26);
    inside.add(s);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 20), mat(0xE8507A, { roughness: 0.4 }));
  cap.position.y = -0.3;
  g.add(jar, inside, cap);
  return shade(g);
}

const flameGeo = new THREE.SphereGeometry(1, 14, 10);
export function candle(i, glowTex) {
  const g = new THREE.Group();
  const col = CANDLES[i % CANDLES.length];
  const stripes = canvasTexture(64, 128, (c, w, h) => {
    c.fillStyle = '#' + col.toString(16).padStart(6, '0'); c.fillRect(0, 0, w, h);
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 9;
    for (let y = -h; y < h * 2; y += 34) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 40); c.stroke(); }
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 16), mat(0xffffff, { map: stripes, roughness: 0.5 }));
  body.position.y = 0.25;
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.07, 6), mat(0x2B2018));
  wick.position.y = 0.53;
  g.add(body, wick);
  shade(g);
  const flame = new THREE.Group();
  flame.position.y = 0.6;
  const outer = new THREE.Mesh(flameGeo, new THREE.MeshStandardMaterial({ color: 0xFFC65A, emissive: 0xFF9A2A, emissiveIntensity: 1.6, roughness: 1 }));
  outer.scale.set(0.045, 0.1, 0.045);
  outer.position.y = 0.04;
  const core = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xFFF6D8 }));
  core.scale.set(0.022, 0.045, 0.022);
  core.position.y = 0.02;
  flame.add(outer, core);
  if (glowTex) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xFFB050, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(0.5);
    glow.position.y = 0.04;
    flame.add(glow);
  }
  flame.scale.setScalar(0.001);
  flame.visible = false;
  g.add(flame);
  g.userData = { flame, lit: 0 };
  return g;
}

export function match(glowTex) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.6, 0.035), mat(0xE6C590, { roughness: 0.7 }));
  stick.position.y = -0.3;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), mat(0xB8281E, { roughness: 0.6 }));
  head.scale.set(1, 1.4, 1);
  g.add(stick, head);
  shade(g);
  const flame = candle(0, glowTex).userData.flame;
  flame.position.y = 0.06;
  g.add(flame);
  g.userData = { flame };
  return g;
}

// ---------- Slices ----------

function sector(r, f0, f1, y0, depth, color) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.absarc(0, 0, r, -f1, -f0, false);
  s.lineTo(0, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  return new THREE.Mesh(geo, mat(color, { roughness: 0.75 }));
}

// One wedge of the iced cake, from angle f0 to f1 (atan2(z, x) in cake space). Its origin sits at
// the wedge's middle so it can be lifted and turned on its own.
export function slice(f0, f1, o = {}) {
  const crumb = o.crumb ?? K.crumb, ice = o.icing ?? K.icing;
  const g = new THREE.Group();
  const parts = [
    sector(R, f0, f1, 0, 0.3, crumb),
    sector(R - 0.02, f0, f1, 0.3, 0.07, K.jam),
    sector(R, f0, f1, 0.37, H - 0.37, crumb)
  ];
  if (ice != null && o.iced !== false) parts.push(sector(RF, f0, f1, H, TOP - H + 0.01, ice));
  const side = new THREE.Mesh(new THREE.CylinderGeometry(RF, RF, TOP + 0.01, 10, 1, true, Math.PI / 2 - f1, f1 - f0), mat(ice, { roughness: 0.5, side: THREE.DoubleSide }));
  side.visible = o.iced !== false;
  side.position.y = (TOP + 0.01) / 2;
  parts.push(side);
  const mid = (f0 + f1) / 2, rc = R * 0.58;
  const cx = Math.cos(mid) * rc, cz = Math.sin(mid) * rc;
  for (const p of parts) { p.position.x -= cx; p.position.z -= cz; g.add(p); }
  g.position.set(cx, 0, cz);
  g.userData = { mid };
  return shade(g);
}

// ---------- Table things ----------

export function knife() {
  const g = new THREE.Group();
  const steel = mat(0xEEF1F3, { roughness: 0.3, metalness: 0.15 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.014), steel);
  blade.position.set(0.5, 0.06, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.07), mat(0xE98BA3, { roughness: 0.45 }));
  handle.position.set(-0.24, 0.04, 0);
  g.add(blade, handle);
  return shade(g);
}

export function fork() {
  const g = new THREE.Group();
  const steel = mat(0xEEF1F3, { roughness: 0.3, metalness: 0.15 });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.55), steel);
  handle.position.z = 0.3;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.12), steel);
  neck.position.z = -0.02;
  g.add(handle, neck);
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.2), steel);
    t.position.set(-0.054 + i * 0.036, 0, -0.17);
    g.add(t);
  }
  return shade(g);
}

// ---------- Gift box ----------

const boxSide = () => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#FBF3E6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#F3B5C3';
  for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 16, h);
});
const boxTop = () => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#FBF3E6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#F3B5C3';
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    if ((i + j) % 2) continue;
    g.beginPath(); g.arc(16 + i * 32, 16 + j * 32, 5, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = '#E98BA3'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
});

// A bakery box: four walls that can fall open, a lid, and a ribbon with a bow.
export function giftBox(half = 1.72, height = 1.62) {
  const g = new THREE.Group();
  const side = mat(0xffffff, { map: boxSide(), roughness: 0.8 });
  const walls = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.sin(a) * half, 0, Math.cos(a) * half);
    pivot.rotation.y = a;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(half * 2, height, 0.04), side);
    wall.position.y = height / 2;
    pivot.add(wall);
    g.add(pivot);
    walls.push(pivot);
  }
  const lid = new THREE.Group();
  const L = half + 0.05, LH = 0.28;
  const top = new THREE.Mesh(new THREE.BoxGeometry(L * 2, 0.04, L * 2), [mat(0xE98BA3), mat(0xE98BA3), mat(0xffffff, { map: boxTop(), roughness: 0.8 }), mat(0xE98BA3), mat(0xE98BA3), mat(0xE98BA3)]);
  top.position.y = LH;
  lid.add(top);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(L * 2, LH, 0.04), mat(0xE98BA3, { roughness: 0.6 }));
    skirt.position.set(Math.sin(a) * L, LH / 2, Math.cos(a) * L);
    skirt.rotation.y = a;
    lid.add(skirt);
  }
  lid.position.y = height - LH + 0.04;
  g.add(lid);
  g.userData = { walls, lid, half, height, top: height + 0.06 };
  return shade(g);
}

export function boxRibbon(half = 1.72, height = 1.62) {
  const g = new THREE.Group();
  const m = mat(C.red, { roughness: 0.45 });
  const L = half + 0.07, top = height + 0.09, w = 0.24;
  for (const a of [0, Math.PI / 2]) {
    const strap = new THREE.Group();
    const over = new THREE.Mesh(new THREE.BoxGeometry(L * 2, 0.025, w), m);
    over.position.y = top;
    strap.add(over);
    for (const s of [-1, 1]) {
      const down = new THREE.Mesh(new THREE.BoxGeometry(0.025, height + 0.08, w), m);
      down.position.set(s * L, (height + 0.08) / 2, 0);
      strap.add(down);
    }
    strap.rotation.y = a;
    g.add(strap);
  }
  const bow = new THREE.Group();
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 10, 32), m);
    loop.scale.set(1.35, 0.75, 1);
    loop.position.set(s * 0.32, 0.16, 0);
    loop.rotation.set(0, s * 0.35, s * 0.3);
    bow.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.6), m);
    tail.position.set(s * 0.16, 0.01, 0.3);
    tail.rotation.y = s * 0.45;
    bow.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), m);
  knot.position.y = 0.12;
  bow.add(knot);
  bow.position.y = top;
  g.add(bow);
  return shade(g);
}
