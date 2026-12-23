// Props and food for the kitchen, built from simple shapes so the page loads fast and needs no
// model files. Sizes are in table units: a dumpling is about one unit long.
import * as THREE from 'three';

export const C = {
  porcelain: 0xFBF8F2,
  red: 0xC8281E,
  gold: 0xD9A441,
  wrapper: 0xF2E4C6,
  steamed: 0xF6EEDD,
  filling: 0xC4846A,
  chive: 0x6F9A49,
  ginger: 0xEBD49A,
  bamboo: 0xD5B07A,
  vinegar: 0x3A1B10
};

export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });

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

// Woven bamboo: vertical slats with a few darker grains.
const bambooSide = () => canvasTexture(512, 64, (g, w, h) => {
  g.fillStyle = '#D8B47E'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) {
    g.fillStyle = x % 16 ? 'rgba(120,80,30,0.16)' : 'rgba(255,240,210,0.25)';
    g.fillRect(x, 0, 2, h);
  }
  g.fillStyle = 'rgba(120,80,30,0.22)'; g.fillRect(0, h * 0.48, w, 3);
}, [3, 1]);

const bambooWeave = () => canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#D6B07A'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    g.fillStyle = (i + j) % 2 ? 'rgba(120,80,30,0.18)' : 'rgba(255,240,210,0.22)';
    g.fillRect(i * 16, j * 16, 16, 16);
  }
}, [4, 4]);

export function bowl(r = 1.1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.45, 0], [0.52, 0.06], [r * 0.82, 0.32], [r, 0.62], [r * 0.95, 0.64], [r * 0.78, 0.34], [0.45, 0.12], [0, 0.1]]),
    mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.975, 0.018, 8, 64), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.63;
  g.add(body, rim);
  return shade(g);
}

// Filling ingredients the cook can pick, each with its own little chunk shape.
export const FILLINGS = {
  pork: { name: 'Pork', color: 0xC4846A, geo: () => new THREE.IcosahedronGeometry(0.11, 1) },
  prawn: { name: 'Prawn', color: 0xF0957A, geo: () => new THREE.TorusGeometry(0.075, 0.038, 8, 14, Math.PI * 1.35) },
  cabbage: { name: 'Cabbage', color: 0xCFE0A0, geo: () => new THREE.BoxGeometry(0.2, 0.03, 0.14) },
  chive: { name: 'Chive', color: 0x5E8F3C, geo: () => new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6) },
  mushroom: { name: 'Mushroom', color: 0x8A6040, geo: () => new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2) },
  tofu: { name: 'Tofu', color: 0xF2EBD6, geo: () => new THREE.BoxGeometry(0.12, 0.12, 0.12) },
  ginger: { name: 'Ginger', color: C.ginger, geo: () => new THREE.BoxGeometry(0.06, 0.06, 0.06) }
};
const fillGeo = {};
const fillMat = {};

// One chunk of a filling ingredient.
export function fillingBit(id) {
  const f = FILLINGS[id];
  fillGeo[id] = fillGeo[id] || f.geo();
  fillMat[id] = fillMat[id] || mat(f.color, { roughness: 0.8 });
  const m = new THREE.Mesh(fillGeo[id], fillMat[id]);
  m.castShadow = true;
  return m;
}

// A small heap of one ingredient, for its chip.
export function fillingHeap(id) {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = fillingBit(id);
    const a = i * 2.4, r = i ? 0.12 + (i % 3) * 0.05 : 0;
    m.position.set(Math.cos(a) * r, 0.05 + (i % 2) * 0.06, Math.sin(a) * r);
    m.rotation.set(i * 0.7, i * 1.3, 0);
    m.scale.setScalar(1.3);
    g.add(m);
  }
  return g;
}

// The colour of the stirred filling: a blend of what went in, by how much of each.
export function fillingColor(counts) {
  const out = new THREE.Color(0, 0, 0);
  let n = 0;
  // Greens and ginger end up as specks, so they colour the mix less than meat and prawn do.
  const weight = { chive: 0.3, cabbage: 0.4, ginger: 0.25 };
  for (const [id, c] of Object.entries(counts)) {
    if (!c) continue;
    const col = new THREE.Color(FILLINGS[id].color);
    const w = c * (weight[id] || 1);
    out.r += col.r * w; out.g += col.g * w; out.b += col.b * w;
    n += w;
  }
  return n ? out.multiplyScalar(1 / n) : new THREE.Color(C.filling);
}

// Minced filling: the blended colour with specks of each ingredient that went in (greens show as flecks).
export function fillingTexture(counts) {
  const base = '#' + fillingColor(counts).getHexString();
  const ids = Object.entries(counts).filter(([, c]) => c > 0);
  const total = ids.reduce((a, [, c]) => a + c, 0) || 1;
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      g.fillStyle = `rgba(${i % 2 ? '255,240,225' : '70,35,20'},0.12)`;
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 0, Math.PI * 2); g.fill();
    }
    for (const [id, c] of ids) {
      g.fillStyle = '#' + new THREE.Color(FILLINGS[id].color).getHexString();
      for (let i = 0; i < Math.round(160 * c / total); i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 1 + Math.random() * 2.2;
        g.beginPath(); g.ellipse(x, y, r * 1.6, r, Math.random() * 3, 0, Math.PI * 2); g.fill();
      }
    }
  });
}

// Paints a filling mesh with the cook's own mix.
export function paintFilling(m, tex) {
  if (!tex) return;
  m.material.map = tex;
  m.material.color.setHex(0xffffff);
  m.material.needsUpdate = true;
}

// The filling bowl's contents: a mound that rises as it is stirred, and the loose chunks on top.
// With no ingredients given it starts empty, and the cook drops chunks in.
export function filling(r = 0.78, counts = null) {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), mat(C.filling, { roughness: 0.85 }));
  mound.scale.set(1, 0.32, 1);
  mound.position.y = 0.2;
  g.add(mound);
  const bits = new THREE.Group();
  g.add(bits);
  g.userData = { mound, bits, r };
  if (counts) {
    for (const [id, c] of Object.entries(counts)) for (let i = 0; i < c * 10; i++) addBit(g, id);
    paintFilling(mound, fillingTexture(counts));
  }
  return shade(g);
}

// Drops one chunk of an ingredient into the bowl's filling.
export function addBit(f, id, born = 0) {
  const { bits, r } = f.userData;
  const m = fillingBit(id);
  const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.85;
  m.position.set(Math.cos(a) * d, 0.3 + Math.random() * 0.08, Math.sin(a) * d);
  m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  m.userData.size = 0.6 + Math.random() * 0.5;
  m.scale.setScalar(m.userData.size);
  m.userData.home = m.position.clone();
  m.userData.born = born;
  bits.add(m);
  return m;
}

export function wrapper() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.03, 48), mat(C.wrapper, { roughness: 0.8 }));
  m.position.y = 0.02;
  return shade(m);
}

export function dollop(color = C.filling, tex = null) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12), mat(color, { roughness: 0.85 }));
  paintFilling(m, tex);
  m.scale.set(1, 0.55, 1);
  return shade(m);
}

// A pleated crescent: a squashed sphere, pinched to a ridge on top and bent into a curve.
let dumplingGeo = null;
function dumplingGeometry() {
  if (dumplingGeo) return dumplingGeo;
  const geo = new THREE.SphereGeometry(0.5, 48, 28);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    const up = Math.max(0, y) / 0.5;
    if (y < 0) y *= 0.22; else y *= 0.82;
    z *= 0.62 * (1 - 0.82 * Math.pow(up, 1.6));
    y += 0.03 * Math.sin(x * 26) * Math.pow(up, 3) * (1 - Math.abs(x) * 1.4);
    x *= 1.18;
    z -= 0.28 * x * x;
    p.setXYZ(i, x, y + 0.06, z);
  }
  geo.computeVertexNormals();
  dumplingGeo = geo;
  return geo;
}

// A dumpling, with its filling hidden inside: the filling shows through a little once steamed,
// and spills out of a split (userData.spill) if it bursts.
export function dumpling(fill = C.filling, tex = null) {
  const m = new THREE.Mesh(dumplingGeometry(), mat(C.wrapper, { roughness: 0.75 }));
  m.userData.fill = new THREE.Color(fill);
  const spill = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 10), mat(fill, { roughness: 0.45 }));
  spill.scale.set(1.3, 0.35, 0.9);
  spill.position.set(0.12, 0.08, 0.26);
  spill.visible = false;
  paintFilling(spill, tex);
  m.add(spill);
  m.userData.spill = spill;
  return shade(m);
}

// Raw (t = 0) to steamed (t = 1): the floury wrapper turns glossy and the filling shows through.
const RAW = new THREE.Color(C.wrapper), STEAMED = new THREE.Color(C.steamed);
export function cookDumpling(d, t) {
  const done = STEAMED.clone().lerp(d.userData.fill || new THREE.Color(C.filling), 0.3);
  d.material.color.copy(RAW).lerp(done, t);
  d.material.roughness = 0.75 - 0.43 * t;
  d.material.emissive = d.material.emissive || new THREE.Color();
  d.material.emissive.setHex(0x2A2418).multiplyScalar(t);
}

export function steam(d) { cookDumpling(d, 1); }

// A burst dumpling: split along the side with the filling oozing out.
export function burst(d) {
  d.userData.burst = true;
  d.userData.spill.visible = true;
  const s = d.userData.base || d.scale;
  d.scale.set(s.x * 1.08, s.y * 0.72, s.z * 1.18);
}

export function steamer(r = 1.55) {
  const g = new THREE.Group();
  const side = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.55, 72, 1, true), mat(0xffffff, { map: bambooSide(), side: THREE.DoubleSide, roughness: 0.8 }));
  side.position.y = 0.28;
  const base = new THREE.Mesh(new THREE.CircleGeometry(r, 72), mat(0xffffff, { map: bambooWeave(), roughness: 0.85 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.04;
  const liner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 72), mat(0xF4ECDD, { roughness: 0.9 }));
  liner.rotation.x = -Math.PI / 2;
  liner.position.y = 0.05;
  g.add(side, base, liner);
  for (const y of [0.04, 0.54]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 10, 72), mat(0xC49A62, { roughness: 0.7 }));
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  g.userData.r = r;
  return shade(g);
}

export function lid(r = 1.55) {
  const g = new THREE.Group();
  const R = r * 1.03;
  const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.26, 72, 1, true), mat(0xffffff, { map: bambooSide(), side: THREE.DoubleSide, roughness: 0.8 }));
  rimMesh.position.y = 0.13;
  const dome = new THREE.Mesh(lathe([[R, 0.26], [R * 0.9, 0.38], [R * 0.6, 0.48], [0, 0.52]], 72), mat(0xffffff, { map: bambooWeave(), side: THREE.DoubleSide, roughness: 0.85 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 10, 72), mat(0xC49A62, { roughness: 0.7 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.26;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 24), mat(0xC49A62, { roughness: 0.6 }));
  knob.position.y = 0.56;
  g.add(rimMesh, dome, band, knob);
  return shade(g);
}

// A red string around the closed steamer, with a bow on top.
export function ribbon(r = 1.55) {
  const g = new THREE.Group();
  const m = mat(C.red, { roughness: 0.45 });
  const R = r * 1.05;
  for (const a of [0, Math.PI / 2]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 96), m);
    loop.scale.set(R, 0.42, 1);
    loop.rotation.y = a;
    loop.position.y = 0.36;
    g.add(loop);
  }
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 32), m);
    bow.scale.set(1.3, 0.8, 1);
    bow.position.set(s * 0.26, 0.86, 0);
    bow.rotation.set(0, 0, s * 0.3);
    g.add(bow);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), m);
  knot.position.y = 0.84;
  g.add(knot);
  return shade(g);
}

export function dipDish() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [0.3, 0], [0.34, 0.04], [0.48, 0.2], [0.46, 0.21], [0.32, 0.07], [0, 0.06]]), mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.31, 0.02, 40), mat(C.vinegar, { roughness: 0.15 }));
  sauce.position.y = 0.07;
  sauce.visible = false;
  g.add(body, sauce);
  // A few slivers of ginger float in the vinegar once it is poured.
  const ginger = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.025), mat(C.ginger, { roughness: 0.6 }));
    s.position.set((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4);
    s.rotation.y = Math.random() * 3;
    ginger.add(s);
  }
  ginger.visible = false;
  g.add(ginger);
  // Beads of chilli oil on top of the sauce, shown by how much was poured.
  const chilli = new THREE.Group();
  const bead = new THREE.CircleGeometry(0.024, 12);
  for (let i = 0; i < 26; i++) {
    const b = new THREE.Mesh(bead, mat(0xD2451E, { roughness: 0.2 }));
    const a = i * 2.4, r = 0.05 + ((i * 37) % 26) / 26 * 0.3;
    b.rotation.x = -Math.PI / 2;
    b.position.set(Math.cos(a) * r, 0.003, Math.sin(a) * r);
    b.scale.setScalar(0.7 + (i % 4) * 0.25);
    b.visible = false;
    chilli.add(b);
  }
  g.add(chilli);
  // Sauce that ran over the rim, spreading on the table.
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), mat(C.vinegar, { roughness: 0.1 }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = 0.006;
  puddle.visible = false;
  g.add(puddle);
  g.userData = { sauce, ginger, chilli, puddle };
  return shade(g);
}

export const SAUCES = {
  vinegar: { name: 'Vinegar', color: C.vinegar, glass: C.vinegar, label: '#C8281E', ink: '#F6E7C8', char: '醋' },
  soy: { name: 'Soy sauce', color: 0x1C0D06, glass: 0x24120A, label: '#E8B53C', ink: '#2A1208', char: '酱' },
  chilli: { name: 'Chilli oil', color: 0xB8361A, glass: 0xC23A1A, label: '#F6E7C8', ink: '#C8281E', char: '辣' }
};

export function bottle(kind = 'vinegar') {
  const k = SAUCES[kind];
  const g = new THREE.Group();
  const glass = new THREE.Mesh(lathe([[0, 0], [0.22, 0], [0.24, 0.04], [0.24, 0.62], [0.2, 0.74], [0.09, 0.86], [0.08, 1.08], [0, 1.08]], 40), mat(k.glass, { roughness: 0.12 }));
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.3, 40, 1, true), mat(0xffffff, {
    map: canvasTexture(256, 96, (c, w, h) => {
      c.fillStyle = k.label; c.fillRect(0, 0, w, h);
      c.fillStyle = k.ink; c.font = '600 54px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(k.char, w * 0.25, h / 2); c.fillText(k.char, w * 0.75, h / 2);
    }),
    roughness: 0.5
  }));
  label.position.y = 0.36;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 24), mat(kind === 'soy' ? 0xE8B53C : C.red, { roughness: 0.4 }));
  cap.position.y = 1.12;
  g.add(glass, label, cap);
  return shade(g);
}

export function chopsticks() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const stick = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, 2, 12), mat(0x3A2016, { roughness: 0.35 }));
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 12), mat(C.gold, { roughness: 0.3, metalness: 0.4 }));
    tip.position.y = 0.86;
    stick.add(body, tip);
    stick.rotation.z = Math.PI / 2;
    stick.position.set(0, 0.04, s * 0.07);
    g.add(stick);
  }
  return shade(g);
}

export function plate(r = 1.7) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.02], [r * 0.6, 0], [r * 0.66, 0.05], [r, 0.14], [r * 0.98, 0.16], [r * 0.64, 0.08], [0, 0.07]]), mat(C.porcelain, { roughness: 0.22, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, 0.014, 8, 80), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.155;
  g.add(body, rim);
  return shade(g);
}
