// Props and food for the ramen: a pot of boiling water, a noodle block that loosens into strands,
// a deep bowl, a jug of broth, the toppings and a cloth wrap for gifts. All built from simple shapes.
import * as THREE from 'three';
import { C, mat } from './models.js';

export const R = {
  noodle: 0xE6C25E,
  cooked: 0xF3DC93,
  broth: 0xE3C189,
  steel: 0xB7BCC2,
  water: 0xCFE2E4,
  cloudy: 0xE9E3CF,
  yolk: 0xF29A1F,
  eggWhite: 0xFFF8EC,
  eggSkin: 0xD9A867,
  pork: 0xEBCDB4,
  sear: 0x8E4A2A,
  nori: 0x1F2B22,
  onion: 0x6FAE3E,
  onionPale: 0xC6E08F,
  wood: 0xD9B07C,
  cloth: 0x2E5274
};

export function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

const lathe = (pts, segs = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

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

// An invisible, generous hit area so small or thin food is easy to tap on a phone.
export function hitArea(r, h = 0.3, y = 0.4) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), new THREE.MeshBasicMaterial());
  m.position.y = y;
  m.visible = false;
  return m;
}

// ---------- Pot ----------
export function pot() {
  const g = new THREE.Group();
  const steel = mat(R.steel, { roughness: 0.32, metalness: 0.55, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.9, 0], [0.98, 0.05], [1.0, 0.12], [1.0, 0.7], [0.96, 0.7], [0.96, 0.1], [0, 0.08]]), steel);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.035, 10, 64), steel);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.71;
  g.add(body, rim);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 20, Math.PI), mat(0x4A3B33, { roughness: 0.5 }));
    h.position.set(s * 1.0, 0.56, 0);
    h.rotation.set(Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    g.add(h);
  }
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.955, 64), mat(R.water, { roughness: 0.08, transparent: true, opacity: 0.88 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.5;
  g.add(water);
  // A pool of bubbles that swell and pop on the water.
  const bubbles = [];
  const bgeo = new THREE.SphereGeometry(0.05, 10, 6);
  const bmat = mat(0xF4FAFA, { roughness: 0.1, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 16; i++) {
    const b = new THREE.Mesh(bgeo, bmat);
    b.visible = false;
    b.userData.age = 1;
    bubbles.push(b);
    g.add(b);
  }
  g.userData = { water, bubbles };
  shade(g);
  water.castShadow = false;
  return g;
}

// ---------- Noodles ----------
// One wavy strand, about one unit long, lying along x. Shared by every strand of one dish.
export function strandGeometry() {
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const x = -0.5 + i / 36;
    pts.push(new THREE.Vector3(x, 0.012 * Math.sin(i * 1.3), 0.035 * Math.sin(x * Math.PI * 11)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, 0.017, 5, false);
}

export function noodleMaterial() {
  return mat(R.noodle, { roughness: 0.55 });
}

// ---------- Bowl ----------
const BOWL_H = 0.8;
const curve = (s) => 1 - Math.pow(1 - s, 1.8);

// A deep ramen bowl: white outside with a red key-pattern band, cream inside, red rim.
// userData.innerR(y) gives the inside radius at a height; userData.broth is the soup surface.
export function ramenBowl(r = 1.3) {
  const g = new THREE.Group();
  const outerX = (s) => 0.55 + (r - 0.55) * curve(s);
  const innerX = (s) => 0.5 + (r - 0.55) * curve(s);
  const outer = [[0, 0.005], [0.5, 0], [0.56, 0.03], [0.55, 0.06]];
  for (let i = 1; i <= 16; i++) { const s = i / 16; outer.push([outerX(s), 0.06 + (BOWL_H - 0.06) * s]); }
  const band = canvasTexture(1024, 128, (c, w, h) => {
    c.fillStyle = '#FBF8F2'; c.fillRect(0, 0, w, h);
    // UV v runs bottom to top along the profile; the band sits just under the rim.
    const y0 = h * 0.08, y1 = h * 0.24;
    c.strokeStyle = '#C8281E'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(0, y0); c.lineTo(w, y0); c.moveTo(0, y1); c.lineTo(w, y1); c.stroke();
    const s = (y1 - y0) - 8;
    c.lineWidth = 3;
    for (let x = 0; x < w; x += s + 6) {
      const t = y0 + 4;
      c.beginPath();
      c.moveTo(x, t + s); c.lineTo(x, t); c.lineTo(x + s, t); c.lineTo(x + s, t + s); c.lineTo(x + s * 0.3, t + s);
      c.lineTo(x + s * 0.3, t + s * 0.35); c.lineTo(x + s * 0.7, t + s * 0.35); c.lineTo(x + s * 0.7, t + s * 0.7);
      c.stroke();
    }
  });
  const outerMesh = new THREE.Mesh(lathe(outer), mat(0xffffff, { map: band, roughness: 0.25 }));
  const inner = [[r - 0.05, BOWL_H]];
  for (let i = 15; i >= 2; i--) { const s = i / 16; inner.push([innerX(s), BOWL_H * s]); }
  inner.push([innerX(0.15) * 0.6, 0.12], [0, 0.12]);
  const innerMesh = new THREE.Mesh(lathe(inner), mat(0xFBF4E6, { roughness: 0.3, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.025, 0.03, 8, 80), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = BOWL_H;
  g.add(outerMesh, innerMesh, rim);
  const innerR = (y) => innerX(Math.max(0.15, Math.min(1, y / BOWL_H)));
  // Broth: a disc with drops of oil on it, sized to the bowl at its level.
  const oil = canvasTexture(256, 256, (c, w, h) => {
    // A pale base with golden drops of fat: the material colour tints it to the broth the cook made.
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h);
    const grad = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,250,236,0.35)'); grad.addColorStop(1, 'rgba(170,120,60,0.22)');
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * w * 0.45, rr = 1.5 + Math.random() * 5;
      c.fillStyle = `rgba(232, 176, 80, ${0.3 + Math.random() * 0.3})`;
      c.beginPath(); c.arc(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, rr, 0, Math.PI * 2); c.fill();
    }
  });
  const broth = new THREE.Mesh(new THREE.CircleGeometry(1, 64), mat(R.broth, { map: oil, roughness: 0.18 }));
  broth.rotation.x = -Math.PI / 2;
  broth.visible = false;
  g.add(broth);
  g.userData = { innerR, broth, r, setLevel(y) { broth.position.y = y; const s = innerR(y) - 0.012; broth.scale.set(s, s, 1); } };
  shade(g);
  broth.castShadow = false;
  return g;
}

// ---------- Broth jug ----------
export function jug() {
  const g = new THREE.Group();
  const glaze = canvasTexture(256, 64, (c, w, h) => {
    c.fillStyle = '#F1E6CF'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2E5274'; c.fillRect(0, h * 0.62, w, h * 0.12);
    c.fillStyle = 'rgba(46,82,116,0.5)'; c.fillRect(0, h * 0.8, w, h * 0.05);
  });
  const body = new THREE.Mesh(lathe([[0, 0], [0.3, 0], [0.36, 0.06], [0.38, 0.4], [0.34, 0.62], [0.3, 0.72], [0.32, 0.78], [0.29, 0.78], [0.27, 0.72], [0.27, 0.1], [0, 0.1]], 40),
    mat(0xffffff, { map: glaze, roughness: 0.3, side: THREE.DoubleSide }));
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 16, 1, true), mat(0xF1E6CF, { roughness: 0.3, side: THREE.DoubleSide }));
  spout.position.set(-0.34, 0.74, 0);
  spout.rotation.z = Math.PI / 2 + 0.5;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 8, 20, Math.PI), mat(0xF1E6CF, { roughness: 0.3 }));
  handle.position.set(0.36, 0.42, 0);
  handle.rotation.z = -Math.PI / 2;
  const tip = new THREE.Object3D();
  tip.position.set(-0.44, 0.8, 0);
  g.add(body, spout, handle, tip);
  g.userData.tip = tip;
  return shade(g);
}

// A falling ribbon of broth from the jug to the bowl.
export function stream() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 10, 1, true), mat(R.broth, { roughness: 0.2 }));
  m.visible = false;
  return m;
}

// ---------- Toppings ----------
export function board(w = 4.4, dpt = 0.9) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, dpt), mat(R.wood, { roughness: 0.75 }));
  top.position.y = 0.04;
  g.add(top);
  return shade(g);
}

// A soft egg cut in half: marinated white, jammy orange yolk.
export function eggHalf() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.25, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(R.eggSkin, { roughness: 0.45 }));
  dome.rotation.x = Math.PI;
  dome.scale.set(1, 0.8, 1.32);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.25, 32), mat(R.eggWhite, { roughness: 0.4 }));
  face.rotation.x = -Math.PI / 2;
  face.scale.set(1, 1.32, 1);
  face.position.y = 0.002;
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(R.yolk, { roughness: 0.25, emissive: 0x3A1800 }));
  yolk.scale.set(1, 0.28, 1.25);
  yolk.position.set(0, 0.003, 0.03);
  g.add(dome, face, yolk);
  return shade(g);
}

// A round slice of rolled pork belly with a seared edge and a spiral of fat.
export function porkSlice() {
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#E2B79A'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255, 244, 226, 0.85)'; c.lineWidth = 9;
    c.beginPath();
    for (let a = 0; a < Math.PI * 7; a += 0.05) {
      const rr = 8 + a * 5.6;
      const x = w / 2 + Math.cos(a) * rr, y = h / 2 + Math.sin(a) * rr;
      if (a === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    c.strokeStyle = '#8E4A2A'; c.lineWidth = 22;
    c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 11, 0, Math.PI * 2); c.stroke();
  });
  const face = mat(0xffffff, { map: tex, roughness: 0.55 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 40), [mat(R.sear, { roughness: 0.5 }), face, face]);
  const g = new THREE.Group();
  g.add(m);
  return shade(g);
}

export function nori() {
  const g = new THREE.Group();
  const tex = canvasTexture(64, 64, (c, w, h) => {
    c.fillStyle = '#1F2B22'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${60 + Math.random() * 40}, ${90 + Math.random() * 40}, 70, 0.35)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.016), mat(0xffffff, { map: tex, roughness: 0.55 }));
  sheet.position.y = 0.39;
  g.add(sheet);
  return shade(g);
}

// Naruto: two slices of white fish cake with a pink swirl and a ridged edge.
export function naruto() {
  const g = new THREE.Group();
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#FFFBF4'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#E2577E'; c.lineWidth = 13; c.lineCap = 'round';
    c.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.05) {
      const rr = 6 + a * 6.2, x = w / 2 + Math.cos(a) * rr, y = h / 2 + Math.sin(a) * rr;
      if (a === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  });
  const face = mat(0xffffff, { map: tex, roughness: 0.45 });
  const geo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 36);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = Math.hypot(v.x, v.z);
    if (r > 0.01) { const k = 1 + 0.07 * Math.sin(Math.atan2(v.z, v.x) * 18); p.setXYZ(i, v.x * k, v.y, v.z * k); }
  }
  geo.computeVertexNormals();
  for (const [x, y, z, rz] of [[-0.12, 0.03, 0.02, 0.1], [0.14, 0.06, -0.03, -0.18]]) {
    const m = new THREE.Mesh(geo, [mat(0xFFFBF4, { roughness: 0.45 }), face, face]);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    g.add(m);
  }
  return shade(g);
}

// A white ceramic soup spoon with a red line, its origin at the middle of the bowl part.
export function renge() {
  const g = new THREE.Group();
  const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  scoop.scale.set(1, 0.42, 1.35);
  scoop.position.y = 0.1;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.55), mat(C.porcelain, { roughness: 0.25 }));
  handle.position.set(0, 0.16, 0.5);
  handle.rotation.x = -0.32;
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.4), mat(C.red, { roughness: 0.4 }));
  line.position.set(0, 0.185, 0.52);
  line.rotation.x = -0.32;
  g.add(scoop, handle, line);
  return shade(g);
}

// Spring onion rings: one shared shape, two greens.
export function onionKit() {
  return {
    geo: new THREE.TorusGeometry(0.045, 0.017, 6, 14),
    mats: [mat(R.onion, { roughness: 0.45 }), mat(R.onionPale, { roughness: 0.45 })]
  };
}

export function smallDish(r = 0.42) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [r * 0.6, 0], [r * 0.7, 0.04], [r, 0.18], [r * 0.95, 0.19], [r * 0.66, 0.07], [0, 0.06]]), mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  g.add(body);
  return shade(g);
}

// Long wooden cooking chopsticks; the group origin is at the tips.
export function cookSticks() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.022, 2.1, 10), mat(0xD8B27A, { roughness: 0.6 }));
    m.position.set(s * 0.05, 1.05, 0);
    m.rotation.z = -s * 0.03;
    g.add(m);
  }
  return shade(g);
}

// ---------- Gift cloth ----------
// An indigo cloth with a white wave pattern, draped over the bowl and tied in a knot on top.
export function cloth(r = 1.3) {
  const g = new THREE.Group();
  const tex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#2E5274'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(246, 239, 226, 0.85)'; c.lineWidth = 3;
    const s = 32;
    for (let row = 0; row < h / (s / 2) + 2; row++) {
      for (let col = -1; col < w / s + 1; col++) {
        const x = col * s + (row % 2 ? s / 2 : 0), y = row * (s / 2);
        for (const rr of [s * 0.5, s * 0.33, s * 0.16]) { c.beginPath(); c.arc(x, y, rr, Math.PI, Math.PI * 2); c.stroke(); }
      }
    }
  }, [5, 2]);
  const m = mat(0xffffff, { map: tex, roughness: 0.92, side: THREE.DoubleSide });
  const R0 = r + 0.2;
  const geo = lathe([[R0 + 0.18, 0.0], [R0 + 0.08, 0.14], [R0 + 0.02, 0.5], [R0, 0.86], [R0 - 0.22, 1.12], [R0 - 0.6, 1.3], [R0 - 1.0, 1.38], [0.3, 1.42], [0, 1.42]], 72);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x), fold = 1 + 0.035 * Math.sin(a * 9) * Math.max(0, 1 - v.y / 0.7);
    p.setXYZ(i, v.x * fold, v.y, v.z * fold);
  }
  geo.computeVertexNormals();
  const drape = new THREE.Mesh(geo, m);
  const knot = new THREE.Group();
  const km = mat(R.cloth, { roughness: 0.9 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12), km);
  ball.scale.set(1.15, 0.85, 1);
  knot.add(ball);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12), km);
    ear.scale.set(1, 0.32, 0.6);
    ear.position.set(s * 0.32, 0.12, 0);
    ear.rotation.z = s * 0.65;
    knot.add(ear);
  }
  knot.position.y = 1.46;
  g.add(drape, knot);
  g.userData = { drape, knot };
  return shade(g);
}

// ---------- Seasoning and spills ----------
// A little dish of tare for the chip row.
export function tareDish(color) {
  const g = smallDish(0.34);
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 10), mat(color, { roughness: 0.25 }));
  m.scale.set(1, 0.22, 1);
  m.position.y = 0.11;
  g.add(m);
  return shade(g);
}

// A spoonful of tare, sitting in a renge.
export function dollop(color) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 10), mat(color, { roughness: 0.22 }));
  m.scale.set(1, 0.4, 1.2);
  return m;
}

// A flat pool: tare in the bottom of the bowl, or broth spilt on the table.
export function pool(color, opacity = 1) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat(color, { roughness: 0.12, transparent: opacity < 1, opacity }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

// Menma: a few strips of seasoned bamboo shoot.
export function menma() {
  const g = new THREE.Group();
  const m = mat(0xC9A25A, { roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.075), m);
    b.position.set((i - 1.5) * 0.02, 0.025 + (i % 2) * 0.03, (i - 1.5) * 0.08);
    b.rotation.y = (i - 1.5) * 0.18;
    g.add(b);
  }
  return shade(g);
}
