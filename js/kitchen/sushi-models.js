// Props and food for the sushi rolls: a bamboo mat, nori, rice, fillings, the rolled pieces, a
// cutting board, a knife, soy sauce, wasabi, pickled ginger and a lacquered bento box.
// All built from simple shapes and small canvas textures, in table units.
import * as THREE from 'three';
import { C, mat } from './models.js';

export const S = {
  nori: 0x1E2A1C,
  rice: 0xFBF9F2,
  salmon: 0xF2875A,
  cucumber: 0x4F8A35,
  avocado: 0xC3D266,
  tuna: 0xB8283A,
  crab: 0xE0503A,
  egg: 0xF4C64A,
  rawRice: 0xE4DED0,
  wasabi: 0x96B947,
  ginger: 0xF3B7B0,
  soy: 0x2B140B,
  slat: 0xD9B67E,
  board: 0xD2A46A,
  lacquer: 0x1D1515
};

// Sizes shared with the dish.
export const NORI_W = 2.2;   // along x, also the length of the log
export const NORI_D = 2.0;   // along z, rolled up into the log
export const R_LOG = 0.36;   // radius of the finished roll
export const PIECES = 6;
export const H_PIECE = NORI_W / PIECES;

function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Grains of rice drawn as tiny ovals.
function grains(g, x0, y0, w, h, n, scale = 1) {
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.random() * w, y = y0 + Math.random() * h;
    g.save();
    g.translate(x, y);
    g.rotate(Math.random() * Math.PI);
    g.fillStyle = Math.random() < 0.5 ? 'rgba(220,212,196,0.9)' : 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.ellipse(0, 0, 3.2 * scale, 1.5 * scale, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

let noriTex = null;
const noriTexture = () => noriTex || (noriTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#26331F'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(70,95,55,0.25)' : 'rgba(8,14,8,0.3)';
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 7, 1 + Math.random() * 2);
  }
}));

let riceTex = null;
export const riceTexture = () => riceTex || (riceTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#F7F3EA'; g.fillRect(0, 0, w, h);
  grains(g, 0, 0, w, h, 1400, 1.1);
}));

// The cut face of a roll: nori ring, rice, and whatever fillings went in, in the middle.
// o.kinds lists the filling strips; mushy rice is greyer and glossy, hard rice is sparse and
// pale, scorched rice has brown flecks.
const capCache = new Map();
const DEFAULT_KINDS = ['salmon', 'cucumber', 'avocado'];
function capTexture(o = {}) {
  const kinds = o.kinds || DEFAULT_KINDS;
  const key = [kinds.join(','), o.mushy ? 1 : 0, o.hard ? 1 : 0, o.scorched ? 1 : 0].join('|');
  if (capCache.has(key)) return capCache.get(key);
  const tex = canvasTexture(256, 256, (g, w, h) => {
    const c = w / 2;
    g.fillStyle = '#1E2A1C'; g.beginPath(); g.arc(c, c, 128, 0, Math.PI * 2); g.fill();
    g.fillStyle = o.mushy ? '#E6E2D6' : o.hard ? '#F1EEE4' : '#F8F5EC';
    g.beginPath(); g.arc(c, c, 115, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(c, c, 115, 0, Math.PI * 2); g.clip();
    grains(g, 0, 0, w, h, o.hard ? 420 : 700, o.mushy ? 2.0 : o.hard ? 1.2 : 1.6);
    if (o.mushy) { g.fillStyle = 'rgba(200,196,182,0.35)'; g.fillRect(0, 0, w, h); }
    if (o.scorched) for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(150,95,40,${0.25 + Math.random() * 0.35})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    g.restore();
    g.strokeStyle = 'rgba(30,42,28,0.55)'; g.lineWidth = 3;
    g.beginPath(); g.arc(c + 4, c + 2, 62, 0.6, 2.4); g.stroke();
    const blob = (x, y, rx, ry, rot, fill, edge) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = fill; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
      if (edge) { g.strokeStyle = edge; g.lineWidth = 5; g.stroke(); }
      g.restore();
    };
    // Fillings cluster in the middle; the more strips, the wider the cluster.
    const n = kinds.length, spread = Math.min(70, 8 + 16 * Math.sqrt(n));
    kinds.forEach((kind, i) => {
      const a = i * 2.4, r = n === 1 ? 0 : spread * Math.sqrt((i + 0.5) / n);
      const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r, rot = a;
      if (kind === 'salmon') {
        blob(x, y, 28, 20, rot, '#F2875A');
        g.strokeStyle = 'rgba(255,235,220,0.8)'; g.lineWidth = 2.5;
        for (let j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(x - 18 + j * 6, y - 10 + j * 8); g.lineTo(x + 14 + j * 6, y + 6 + j * 8); g.stroke(); }
      } else if (kind === 'tuna') blob(x, y, 27, 20, rot, '#B8283A', '#8E1C2A');
      else if (kind === 'cucumber') blob(x, y, 17, 17, 0, '#CFE4A0', '#3E7A2A');
      else if (kind === 'avocado') blob(x, y, 30, 15, rot, '#C7D66A', '#7E9A3A');
      else if (kind === 'crab') { blob(x, y, 17, 17, 0, '#FBF4EC'); g.fillStyle = '#E0503A'; g.beginPath(); g.arc(x, y, 17, Math.PI + rot, rot); g.fill(); }
      else if (kind === 'egg') { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = '#F4C64A'; g.fillRect(-20, -14, 40, 28); g.strokeStyle = '#D9A22E'; g.lineWidth = 3; g.strokeRect(-20, -14, 40, 28); g.restore(); }
    });
  });
  capCache.set(key, tex);
  return tex;
}

// ---------- Bamboo mat ----------
// Slats run along x, like the roll. Each slat carries two bits of string so the binding moves with it.
export function bambooMat(depth = 2.4, width = 2.7) {
  const g = new THREE.Group();
  const r = 0.046, n = Math.round(depth / (r * 2.15));
  const geo = new THREE.CylinderGeometry(r, r, width, 10);
  geo.rotateZ(Math.PI / 2);
  const tie = new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.05, 10);
  tie.rotateZ(Math.PI / 2);
  const mats = [mat(S.slat, { roughness: 0.7 }), mat(0xCFA96F, { roughness: 0.7 }), mat(0xE2C28E, { roughness: 0.7 })];
  const string = mat(0x6E5232, { roughness: 0.8 });
  g.userData.slats = [];
  for (let i = 0; i < n; i++) {
    const s = new THREE.Group();
    s.add(new THREE.Mesh(geo, mats[i % 3]));
    for (const x of [-0.85, 0, 0.85]) { const t = new THREE.Mesh(tie, string); t.position.x = x; s.add(t); }
    const z = -depth / 2 + r + i * (depth - 2 * r) / (n - 1);
    s.position.set(0, r, z);
    s.userData.z0 = z;
    g.add(s);
    g.userData.slats.push(s);
  }
  g.userData.r = r;
  return shade(g);
}

// ---------- Nori sheet, with rice and fillings on top ----------
export function noriSheet(clip) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(NORI_W, 0.012, NORI_D), mat(0xffffff, { map: noriTexture(), roughness: 0.55, clippingPlanes: clip ? [clip] : null, clipShadows: true }));
  return shade(m);
}

export function riceBowl() {
  const g = new THREE.Group();
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.3, 0], [0.34, 0.04], [0.56, 0.24], [0.68, 0.46], [0.65, 0.47], [0.53, 0.26], [0.3, 0.09], [0, 0.08]]),
    mat(0x2F4A63, { roughness: 0.35, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.014, 8, 48), mat(0xF4EEE2, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.465;
  const rice = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 16), mat(0xffffff, { map: riceTexture(), roughness: 0.8 }));
  rice.scale.set(1, 0.42, 1);
  rice.position.y = 0.34;
  g.add(body, rim, rice);
  g.userData.rice = rice;
  return shade(g);
}

// A flat wooden rice paddle.
export function paddle() {
  const g = new THREE.Group();
  const wood = mat(0xE6CB9A, { roughness: 0.6 });
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 28), wood);
  blade.scale.set(1, 1, 1.25);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.75), wood);
  handle.position.z = 0.62;
  g.add(blade, handle);
  return shade(g);
}

// The three fillings, as long strips (axis along x) and as small pieces on a plate.
const strip = (len, r, color, sy, sz) => {
  const geo = new THREE.CapsuleGeometry(r, len - 2 * r, 6, 14);
  geo.rotateZ(Math.PI / 2);
  geo.scale(1, sy, sz);
  return geo;
};

export function fillingStrip(kind, clip) {
  const o = { clippingPlanes: clip ? [clip] : null, clipShadows: true };
  let m;
  if (kind === 'salmon') {
    m = new THREE.Mesh(strip(NORI_W - 0.12, 0.085, 0, 0.85, 1), mat(S.salmon, { roughness: 0.45, ...o }));
  } else if (kind === 'tuna') {
    m = new THREE.Mesh(strip(NORI_W - 0.12, 0.085, 0, 0.85, 1), mat(S.tuna, { roughness: 0.4, ...o }));
  } else if (kind === 'crab') {
    m = new THREE.Group();
    const white = new THREE.Mesh(strip(NORI_W - 0.14, 0.065, 0, 1, 1), mat(0xFBF4EC, { roughness: 0.5, ...o }));
    const red = new THREE.Mesh(strip(NORI_W - 0.15, 0.066, 0, 0.55, 1), mat(S.crab, { roughness: 0.45, ...o }));
    red.position.y = 0.03;
    m.add(white, red);
  } else if (kind === 'egg') {
    m = new THREE.Mesh(new THREE.BoxGeometry(NORI_W - 0.14, 0.12, 0.14), mat(S.egg, { roughness: 0.6, ...o }));
  } else if (kind === 'cucumber') {
    m = new THREE.Mesh(strip(NORI_W - 0.16, 0.06, 0, 1, 1), mat(S.cucumber, { roughness: 0.5, ...o }));
  } else {
    m = new THREE.Mesh(strip(NORI_W - 0.14, 0.08, 0, 0.7, 1.15), mat(S.avocado, { roughness: 0.55, ...o }));
  }
  return shade(m);
}

export function fillingSource(kind) {
  const g = new THREE.Group();
  if (kind === 'tuna' || kind === 'egg') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.3), mat(S[kind], { roughness: kind === 'egg' ? 0.6 : 0.4 }));
    b.position.y = 0.11;
    g.add(b);
  } else if (kind === 'crab') {
    for (let i = 0; i < 2; i++) {
      const white = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 16), mat(0xFBF4EC, { roughness: 0.5 }));
      white.rotation.z = Math.PI / 2;
      white.position.set(0, 0.07, (i - 0.5) * 0.16);
      const red = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.552, 16, 1, false, 0, Math.PI), mat(S.crab, { roughness: 0.45 }));
      red.rotation.z = Math.PI / 2;
      red.position.copy(white.position);
      g.add(white, red);
    }
  } else if (kind === 'salmon') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), mat(S.salmon, { roughness: 0.45 }));
    b.position.y = 0.1;
    g.add(b);
    for (let i = 0; i < 4; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.202, 0.302), mat(0xFFE1CC, { roughness: 0.5 }));
      line.position.set(-0.18 + i * 0.12, 0.1, 0);
      line.rotation.y = 0.35;
      line.scale.z = 0.92;
      g.add(line);
    }
  } else if (kind === 'cucumber') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 18), mat(S.cucumber, { roughness: 0.45 }));
    c.rotation.z = Math.PI / 2;
    c.position.y = 0.1;
    const end = new THREE.Mesh(new THREE.CircleGeometry(0.09, 18), mat(0xD6E8A8, { roughness: 0.6 }));
    end.rotation.y = Math.PI / 2;
    end.position.set(0.311, 0.1, 0);
    g.add(c, end);
  } else {
    const skin = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3F5222, { roughness: 0.7, side: THREE.DoubleSide }));
    skin.rotation.x = Math.PI;
    skin.scale.set(1, 0.9, 1.35);
    skin.position.y = 0.2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.215, 24), mat(S.avocado, { roughness: 0.55 }));
    face.rotation.x = -Math.PI / 2;
    face.scale.set(1, 1.35, 1);
    face.position.y = 0.201;
    const pit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 10), mat(0x7A4A2A, { roughness: 0.4 }));
    pit.position.set(0, 0.2, 0.04);
    pit.scale.y = 0.6;
    g.add(skin, face, pit);
  }
  return shade(g);
}

// ---------- The roll ----------
// One piece of the roll, standing up: nori around the side, the cut face on top and bottom.
export function piece(o = {}) {
  const g = new THREE.Group();
  const side = new THREE.Mesh(new THREE.CylinderGeometry(R_LOG, R_LOG, H_PIECE * 0.985, 36, 1, true), mat(0xffffff, { map: noriTexture(), roughness: 0.5 }));
  const face = mat(0xffffff, { map: capTexture(o), roughness: o.mushy ? 0.45 : 0.75 });
  const top = new THREE.Mesh(new THREE.CircleGeometry(R_LOG * 0.995, 36), face);
  top.rotation.x = -Math.PI / 2;
  top.position.y = H_PIECE * 0.49;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(R_LOG * 0.995, 36), face);
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = -H_PIECE * 0.49;
  // Rice bulges a little at the cut.
  const bump = new THREE.Mesh(new THREE.SphereGeometry(R_LOG * 0.86, 28, 8, 0, Math.PI * 2, 0, 0.5), mat(0xffffff, { map: riceTexture(), roughness: 0.8 }));
  bump.position.y = H_PIECE * 0.49 - R_LOG * 0.86 * Math.cos(0.5) + 0.006;
  bump.visible = false;
  g.add(side, top, bottom, bump);
  g.userData.bump = bump;
  return shade(g);
}

// The whole roll: the pieces side by side along x.
export function roll(o = {}) {
  const g = new THREE.Group();
  g.userData.pieces = [];
  for (let i = 0; i < PIECES; i++) {
    const p = piece(o);
    p.rotation.z = Math.PI / 2;
    p.position.x = (i - (PIECES - 1) / 2) * H_PIECE;
    p.userData.x0 = p.position.x;
    g.add(p);
    g.userData.pieces.push(p);
  }
  return g;
}

// ---------- Cooking the rice ----------
const lathe = (pts, segs = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

// A steel pot with a glass lid. Inside: a bed of rice (its height and colour change as it cooks)
// and water that rises as you pour and sinks as the rice drinks it.
export const POT_R = 0.8;
export function ricePot(r = POT_R) {
  const g = new THREE.Group();
  const steel = mat(0xC9CED3, { roughness: 0.28, metalness: 0.65, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.02], [r * 0.94, 0.02], [r, 0.07], [r, 0.62], [r + 0.035, 0.655], [r - 0.015, 0.66], [r - 0.03, 0.08], [r * 0.92, 0.065], [0, 0.065]]), steel);
  g.add(body);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 20, Math.PI), mat(0x2B2B2B, { roughness: 0.5 }));
    h.rotation.set(-Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    h.position.set(s * (r + 0.02), 0.52, 0);
    g.add(h);
  }
  const bedGeo = new THREE.CylinderGeometry(r * 0.955, r * 0.94, 1, 44);
  bedGeo.translate(0, 0.5, 0);
  const rice = new THREE.Mesh(bedGeo, mat(S.rawRice, { map: riceTexture(), roughness: 0.75 }));
  rice.position.y = 0.065;
  rice.scale.y = 0.11;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.965, r * 0.965, 0.02, 44), mat(0xCFE3EC, { roughness: 0.05, transparent: true, opacity: 0.55 }));
  water.visible = false;
  const lid = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 1.6, 40, 8, 0, Math.PI * 2, 0, 0.62), mat(0xB9CCD6, { roughness: 0.05, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  dome.position.y = -r * 1.6 * Math.cos(0.62);
  const band = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.025, 8, 48), steel);
  band.rotation.x = Math.PI / 2;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.1, 16), mat(0x2B2B2B, { roughness: 0.5 }));
  knob.position.y = r * 1.6 * (1 - Math.cos(0.62)) + 0.04;
  lid.add(dome, band, knob);
  lid.visible = false;
  g.add(rice, water, lid);
  g.userData = { r, rice, water, lid };
  return shade(g);
}

// A gas ring under the pot, with a crown of small blue flames.
export function burner() {
  const g = new THREE.Group();
  const iron = mat(0x2A2726, { roughness: 0.55, metalness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.06, 40), iron);
  base.position.y = 0.03;
  g.add(base);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.08), iron);
    arm.position.set(Math.cos((i / 4) * Math.PI * 2) * 0.55, 0.09, Math.sin((i / 4) * Math.PI * 2) * 0.55);
    arm.rotation.y = -(i / 4) * Math.PI * 2;
    g.add(arm);
  }
  shade(g);
  const flames = new THREE.Group();
  const cone = new THREE.ConeGeometry(0.05, 0.16, 6);
  cone.translate(0, 0.08, 0);
  const blue = new THREE.MeshBasicMaterial({ color: 0x4F8BFF, transparent: true, opacity: 0.85, depthWrite: false });
  const tip = new THREE.MeshBasicMaterial({ color: 0xFFB04A, transparent: true, opacity: 0.8, depthWrite: false });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const f = new THREE.Mesh(cone, i % 3 ? blue : tip);
    f.position.set(Math.cos(a) * 0.84, 0.07, Math.sin(a) * 0.84);
    f.userData.k = 0.7 + Math.random() * 0.6;
    flames.add(f);
  }
  flames.visible = false;
  g.add(flames);
  g.userData.flames = flames;
  return g;
}

// A water jug, spout towards -x.
export function waterJug() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(lathe([[0, 0], [0.24, 0], [0.27, 0.06], [0.27, 0.62], [0.24, 0.68], [0, 0.68]], 36), mat(0xD8E8EE, { roughness: 0.05, transparent: true, opacity: 0.45 }));
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.42, 32), mat(0x9CC7DA, { roughness: 0.1, transparent: true, opacity: 0.6 }));
  water.position.y = 0.23;
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 12, 1, true), mat(0xD8E8EE, { roughness: 0.05, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
  spout.rotation.z = Math.PI / 2 + 0.5;
  spout.position.set(-0.29, 0.62, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 20, Math.PI), mat(0x3A6E86, { roughness: 0.4 }));
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.27, 0.38, 0);
  g.add(glass, water, spout, handle);
  return shade(g);
}

export function waterDrop() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0xBFDDEA, { roughness: 0.05, transparent: true, opacity: 0.8 }));
  m.scale.set(1, 1.5, 1);
  return m;
}

// A loose clump of rice or a bit of filling, for spills.
export function crumb(kind) {
  const color = kind === 'rice' ? S.rice : S[kind] || S.salmon;
  const m = new THREE.Mesh(kind === 'rice' ? new THREE.SphereGeometry(0.05, 7, 5) : new THREE.BoxGeometry(0.12, 0.08, 0.09), mat(color, { roughness: 0.6 }));
  if (kind === 'rice') m.scale.set(1.3, 0.7, 1);
  m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
  m.castShadow = true;
  return m;
}

// A flat puddle of spilled sauce on the table.
export function puddle(color = S.soy) {
  const geo = new THREE.CircleGeometry(1, 28);
  const p = geo.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i));
    const k = 1 + Math.sin(a * 3) * 0.12 + Math.sin(a * 5 + 1) * 0.08;
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(color, { roughness: 0.08 }));
  m.receiveShadow = true;
  return m;
}

// ---------- Board and knife ----------
export function board(w = 3.0, d = 1.9) {
  const g = new THREE.Group();
  const tex = canvasTexture(512, 256, (c, W, H) => {
    c.fillStyle = '#D6A86C'; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 3 + Math.random() * 6) {
      c.strokeStyle = `rgba(130,80,35,${0.05 + Math.random() * 0.08})`;
      c.lineWidth = 1 + Math.random() * 1.5;
      c.beginPath(); c.moveTo(0, y);
      for (let x = 0; x <= W; x += 32) c.lineTo(x, y + Math.sin(x / 60 + y) * 2);
      c.stroke();
    }
  });
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), [mat(0xC08F55, { roughness: 0.7 }), mat(0xC08F55, { roughness: 0.7 }), mat(0xffffff, { map: tex, roughness: 0.7 }), mat(0xB9884F), mat(0xC9975C, { roughness: 0.7 }), mat(0xC9975C, { roughness: 0.7 })]);
  top.position.y = 0.08;
  g.add(top);
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, d - 0.2), mat(0xA8783F, { roughness: 0.8 }));
    foot.position.set(x, 0.02, 0);
    g.add(foot);
  }
  g.userData.top = 0.13;
  return shade(g);
}

export function knife() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 1.0), mat(0xDCE2E6, { roughness: 0.22, metalness: 0.65 }));
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 1.0), mat(0xF6F8FA, { roughness: 0.15, metalness: 0.7 }));
  edge.position.y = -0.15;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.55, 14), mat(0x6B4426, { roughness: 0.55 }));
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0.06, 0.77);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 14), mat(0x1C1414, { roughness: 0.4 }));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.06, 0.5);
  g.add(blade, edge, handle, collar);
  return shade(g);
}

// A small mark on the board where to cut.
export function cutMark() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.22), mat(0x8B5A2B, { roughness: 0.8 }));
  m.receiveShadow = true;
  return m;
}

// ---------- Soy sauce, wasabi, ginger ----------
export function soyBottle() {
  const g = new THREE.Group();
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 36);
  const glass = new THREE.Mesh(lathe([[0, 0], [0.2, 0], [0.24, 0.05], [0.25, 0.42], [0.2, 0.56], [0.12, 0.62], [0, 0.62]]), mat(S.soy, { roughness: 0.12 }));
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.06, 36), mat(0xF4EEE2, { roughness: 0.4 }));
  shoulder.position.y = 0.3;
  const cap = new THREE.Mesh(lathe([[0, 0.6], [0.15, 0.6], [0.15, 0.74], [0.07, 0.8], [0.04, 0.92], [0, 0.92]]), mat(C.red, { roughness: 0.4 }));
  g.add(glass, shoulder, cap);
  return shade(g);
}

export function leaf() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, 0);
  shape.quadraticCurveTo(0, 0.42, 0.55, 0);
  shape.quadraticCurveTo(0, -0.42, -0.55, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, mat(0x4E8A3A, { roughness: 0.45 }));
  const vein = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.006, 0.02), mat(0x8DBE6A, { roughness: 0.5 }));
  vein.position.y = 0.023;
  g.add(m, vein);
  return shade(g);
}

export function wasabi() {
  const geo = new THREE.SphereGeometry(0.14, 20, 12);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const up = Math.max(0, v.y) / 0.14;
    v.x *= 1 - 0.35 * up; v.z *= 1 - 0.35 * up;
    v.y = v.y < 0 ? v.y * 0.2 : v.y * 0.95 + 0.04 * up * up;
    p.setXYZ(i, v.x, v.y + 0.03, v.z);
  }
  geo.computeVertexNormals();
  return shade(new THREE.Mesh(geo, mat(S.wasabi, { roughness: 0.85 })));
}

export function gingerSlice() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 8), mat(S.ginger, { roughness: 0.4 }));
  m.scale.set(1, 0.12, 0.7);
  return shade(m);
}

// ---------- Bento box ----------
export const BOX = { w: 2.7, d: 1.82, h: 0.5, t: 0.06 };

export function bentoBox() {
  const g = new THREE.Group();
  const out = mat(S.lacquer, { roughness: 0.28 });
  const inn = mat(0xA3241C, { roughness: 0.35 });
  const { w, d, h, t } = BOX;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), [out, out, inn, out, out, out]);
  floor.position.y = t / 2;
  g.add(floor);
  const wall = (sx, sz, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), out);
    m.position.set(x, h / 2, z);
    const lin = new THREE.Mesh(new THREE.BoxGeometry(sx === t ? 0.004 : sx - 2 * t, h - t, sz === t ? 0.004 : sz - 2 * t), inn);
    lin.position.set(x + (sx === t ? -Math.sign(x) * (t / 2 + 0.002) : 0), h / 2 + t / 2, z + (sz === t ? -Math.sign(z) * (t / 2 + 0.002) : 0));
    g.add(m, lin);
  };
  wall(w, t, 0, -d / 2 + t / 2);
  wall(w, t, 0, d / 2 - t / 2);
  wall(t, d, -w / 2 + t / 2, 0);
  wall(t, d, w / 2 - t / 2, 0);
  g.children.forEach((m) => { m.castShadow = true; m.receiveShadow = true; });
  g.userData.floor = t;
  return g;
}

export function bentoLid() {
  const g = new THREE.Group();
  const { w, d } = BOX;
  const W = w + 0.06, D = d + 0.06;
  const out = mat(S.lacquer, { roughness: 0.25 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, D), out);
  top.position.y = 0.04;
  g.add(top);
  const skirt = 0.16;
  for (const [sx, sz, x, z] of [[W, 0.03, 0, -D / 2 + 0.015], [W, 0.03, 0, D / 2 - 0.015], [0.03, D, -W / 2 + 0.015, 0], [0.03, D, W / 2 - 0.015, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, skirt, sz), out);
    m.position.set(x, -skirt / 2 + 0.01, z);
    g.add(m);
  }
  // A gold line around the top and a round gold crest.
  const gold = mat(C.gold, { roughness: 0.3, metalness: 0.5 });
  for (const [sx, sz, x, z] of [[W - 0.3, 0.025, 0, -D / 2 + 0.15], [W - 0.3, 0.025, 0, D / 2 - 0.15], [0.025, D - 0.3, -W / 2 + 0.15, 0], [0.025, D - 0.3, W / 2 - 0.15, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.006, sz), gold);
    m.position.set(x, 0.083, z);
    g.add(m);
  }
  const crest = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 40), gold);
  crest.rotation.x = Math.PI / 2;
  crest.position.set(-0.75, 0.085, 0.3);
  g.add(crest);
  return shade(g);
}

// String around the closed box, with a bow on top. Origin at the table, centred on the box.
export function bentoString() {
  const g = new THREE.Group();
  const m = mat(C.red, { roughness: 0.45 });
  const { w, d, h } = BOX;
  const W = w + 0.08, D = d + 0.08, top = h + 0.09, cord = 0.04;
  const band = (sx, sy, sz, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); g.add(b); };
  band(W, cord, cord * 1.3, 0, top, 0);
  band(cord * 1.3, cord, D, 0, top, 0);
  for (const s of [-1, 1]) {
    band(cord, top, cord * 1.3, s * W / 2, top / 2, 0);
    band(cord * 1.3, top, cord, 0, top / 2, s * D / 2);
  }
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 32), m);
    bow.scale.set(1.3, 0.8, 1);
    bow.position.set(s * 0.26, top + 0.16, 0);
    bow.rotation.set(0, 0, s * 0.3);
    g.add(bow);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.4), m);
    tail.position.set(s * 0.12, top + 0.02, 0.24);
    tail.rotation.y = s * 0.5;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), m);
  knot.position.y = top + 0.12;
  g.add(knot);
  return shade(g);
}

// ---------- Sesame ----------
export function shaker() {
  const g = new THREE.Group();
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 28), mat(0xF4EBD6, { roughness: 0.15, transparent: true, opacity: 0.9 }));
  const seeds = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 24), mat(0xE9D7A6, { roughness: 0.9 }));
  seeds.position.y = -0.07;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 28), mat(C.red, { roughness: 0.4 }));
  cap.position.y = 0.26;
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.17, 28), mat(0x8F1D16, { roughness: 0.5 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.311;
  g.add(jar, seeds, cap, top);
  for (let i = 0; i < 5; i++) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.022, 8), mat(0x2A100C));
    hole.rotation.x = -Math.PI / 2;
    const a = (i / 5) * Math.PI * 2;
    hole.position.set(Math.cos(a) * 0.08, 0.313, Math.sin(a) * 0.08);
    g.add(hole);
  }
  return shade(g);
}

let seedGeo = null;
const seedMats = [];
export function seed() {
  if (!seedGeo) { seedGeo = new THREE.SphereGeometry(0.024, 7, 5); seedGeo.scale(1, 0.4, 0.62); }
  if (!seedMats.length) seedMats.push(mat(0xF1E2B8, { roughness: 0.5 }), mat(0xF1E2B8, { roughness: 0.5 }), mat(0x2E2723, { roughness: 0.5 }));
  const m = new THREE.Mesh(seedGeo, seedMats[Math.floor(Math.random() * 3)]);
  m.rotation.y = Math.random() * Math.PI;
  m.castShadow = true;
  return m;
}
