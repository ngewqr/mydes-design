// Props for fried rice: a wok on a burner with flames, small bowls, a cleaver, a soy bottle, a
// porcelain spoon and a takeaway box. The loose food (grains, peas, carrot, egg, spring onion) is a
// set of instanced bits that live in "containers" and fly between them in arcs (see Bits).
import * as THREE from 'three';
import { C, mat } from './models.js';

export const FR = {
  rice: 0xF7F2E6,
  toasted: 0xF1E2C0,
  golden: 0xD69B4C,
  pea: 0x7DB548,
  carrot: 0xEC7A2C,
  egg: 0xF6CB45,
  eggWhite: 0xFBF8F0,
  yolk: 0xF2A81D,
  shell: 0xEBD3B0,
  onion: 0x6FA24A,
  onionPale: 0xDDEBC4,
  iron: 0x34302E,
  wood: 0xB9854E,
  board: 0xDDB680,
  steel: 0xC9CDD1,
  soy: 0x2A140B
};

function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}
const lathe = (pts, segs = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Near-white speckle of little grains, tinted by the material colour (white, then golden with soy).
let riceTex = null;
export function riceTexture() {
  if (riceTex) return riceTex;
  riceTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#F4EFE4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.save();
      g.translate(Math.random() * w, Math.random() * h);
      g.rotate(Math.random() * Math.PI);
      g.fillStyle = Math.random() < 0.5 ? '#FFFFFF' : 'rgba(170,150,120,0.35)';
      g.beginPath(); g.ellipse(0, 0, 6, 2.6, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  });
  riceTex.wrapS = riceTex.wrapT = THREE.RepeatWrapping;
  riceTex.repeat.set(2, 2);
  return riceTex;
}

// A dome of rice under the loose grains: a hemisphere scaled to (radius, height, radius).
const domeGeo = new THREE.SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2);
export function riceBed(material, radius) {
  const m = new THREE.Mesh(domeGeo, material);
  m.userData.r = radius;
  m.scale.set(radius, 0.001, radius);
  m.visible = false;
  m.receiveShadow = true;
  return m;
}
export function setBed(bed, h) {
  bed.visible = h > 0.004;
  bed.scale.set(bed.userData.r, Math.max(0.001, h), bed.userData.r);
}

// ---------- Loose bits ----------
// Every grain or piece is an instance with a container (an object with center(), top(r), scale())
// and a spot (lx, lz) in it. It sits on the container's surface; send() flies it to a new spot in
// an arc. Containers can move and grow, and their bits follow.
export class Bits {
  constructor(k) {
    this.k = k;
    this.items = [];
    this.kinds = {};
    this.dummy = new THREE.Object3D();
    this.v = new THREE.Vector3();
    this.w = new THREE.Vector3();
  }

  kind(name, geo, material, n, tilt = Math.PI) {
    const mesh = new THREE.InstancedMesh(geo, material, n);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.k.stage.add(mesh);
    this.kinds[name] = { mesh, used: 0, n, tilt };
  }

  add(kind, c, lx = 0, lz = 0, dy = 0, s = 1) {
    const K = this.kinds[kind];
    if (K.used >= K.n) return null;
    const it = {
      kind, i: K.used++, c, lx, lz, dy, s, fly: null,
      rx: (Math.random() - 0.5) * K.tilt, ry: Math.random() * Math.PI * 2, rz: (Math.random() - 0.5) * K.tilt
    };
    this.items.push(it);
    return it;
  }

  of(c, kind) { return this.items.filter((it) => it.c === c && it.s > 0 && (!kind || it.kind === kind)); }

  place(c, lx, lz, dy, out) {
    const o = c.center();
    const sc = c.scale();
    return out.set(o.x + lx * sc, o.y + (c.top(Math.hypot(lx, lz)) + dy) * sc, o.z + lz * sc);
  }

  // Flies an item into container c at spot (lx, lz), starting after `delay` ms.
  send(it, c, lx, lz, { delay = 0, ms = 500, arc = 0.6, spin = 5, dy } = {}) {
    it.fly = { at: performance.now() + delay, ms, arc, spin: (Math.random() - 0.5) * spin, src: { c: it.c, lx: it.lx, lz: it.lz, dy: it.dy }, from: null };
    it.c = c; it.lx = lx; it.lz = lz;
    if (dy != null) it.dy = dy;
  }

  update(now) {
    const { dummy, v } = this;
    for (const it of this.items) {
      const K = this.kinds[it.kind];
      let spin = 0, sc;
      if (it.fly && now < it.fly.at) {
        const s = it.fly.src;
        this.place(s.c, s.lx, s.lz, s.dy, v);
        sc = s.c.scale();
      } else if (it.fly) {
        const f = it.fly;
        if (!f.from) { const s = f.src; f.from = this.place(s.c, s.lx, s.lz, s.dy, new THREE.Vector3()); f.s0 = s.c.scale(); }
        const e = Math.min(1, (now - f.at) / f.ms);
        this.place(it.c, it.lx, it.lz, it.dy, this.w);
        v.lerpVectors(f.from, this.w, e);
        v.y += Math.sin(Math.PI * e) * f.arc;
        spin = f.spin * e;
        sc = f.s0 + (it.c.scale() - f.s0) * e;
        if (e >= 1) it.fly = null;
      } else {
        this.place(it.c, it.lx, it.lz, it.dy, v);
        sc = it.c.scale();
      }
      dummy.position.copy(v);
      dummy.rotation.set(it.rx + spin, it.ry, it.rz + spin * 0.6);
      dummy.scale.setScalar(Math.max(0.0001, it.s * sc));
      dummy.updateMatrix();
      K.mesh.setMatrixAt(it.i, dummy.matrix);
    }
    for (const K of Object.values(this.kinds)) { K.mesh.count = K.used; K.mesh.instanceMatrix.needsUpdate = true; }
  }
}

// Mix-ins the cook can add as they like. Each has a shape and a colour.
export const MIX = {
  pea: { name: 'Peas', color: FR.pea, geo: () => new THREE.SphereGeometry(0.045, 10, 8), rough: 0.45 },
  carrot: { name: 'Carrot', color: FR.carrot, geo: () => new THREE.BoxGeometry(0.075, 0.07, 0.075), rough: 0.55 },
  corn: { name: 'Corn', color: 0xF4C430, geo: () => { const g = new THREE.SphereGeometry(0.042, 8, 6); g.scale(1, 0.8, 1.15); return g; }, rough: 0.4 },
  prawn: { name: 'Prawns', color: 0xF29070, geo: () => new THREE.TorusGeometry(0.075, 0.032, 8, 14, Math.PI * 1.4), rough: 0.45, tilt: 0.5 },
  charsiu: { name: 'Char siu', color: 0xB4402A, geo: () => new THREE.BoxGeometry(0.11, 0.07, 0.11), rough: 0.5 },
  sausage: { name: 'Lap cheong', color: 0x9E2F33, geo: () => new THREE.CylinderGeometry(0.055, 0.055, 0.035, 14), rough: 0.35 }
};

// A little heap of one mix-in, for its chip.
export function mixIcon(kind, n = 7) {
  const g = new THREE.Group();
  const spec = MIX[kind], geo = spec.geo(), m = mat(spec.color, { roughness: spec.rough });
  for (let i = 0; i < n; i++) {
    const o = new THREE.Mesh(geo, m);
    const a = i * 2.4, r = i ? 0.07 + (i % 3) * 0.04 : 0;
    o.position.set(Math.cos(a) * r, (i % 2) * 0.03, Math.sin(a) * r);
    o.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    g.add(o);
  }
  return shade(g);
}

// The loose food: rice sharing one grain material so soy can turn it golden, the mix-ins, egg,
// spring onion and white pepper.
export function foodKinds(bits, grainMat) {
  const grain = new THREE.CapsuleGeometry(0.019, 0.05, 2, 6);
  bits.kind('rice', grain, grainMat, 440);
  for (const [k, spec] of Object.entries(MIX)) bits.kind(k, spec.geo(), mat(spec.color, { roughness: spec.rough }), 60, spec.tilt);
  const curd = new THREE.IcosahedronGeometry(0.07, 0);
  curd.scale(1, 0.6, 1);
  bits.kind('egg', curd, mat(FR.egg, { roughness: 0.7 }), 26, 0.6);
  const ring = new THREE.TorusGeometry(0.042, 0.017, 6, 14);
  ring.rotateX(Math.PI / 2);
  bits.kind('onion', ring, mat(FR.onion, { roughness: 0.5 }), 24, 0.5);
  bits.kind('pepper', new THREE.SphereGeometry(0.013, 5, 4), mat(0x8E8370, { roughness: 0.8 }), 80, 0.2);
}

export const WOK_R = 1.25;
export const wokSurf = (r) => 0.28 + 0.57 * Math.pow(Math.min(r, WOK_R) / WOK_R, 2);

export function wok() {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 14; i++) { const r = (WOK_R * i) / 14; pts.push([r, wokSurf(r)]); }
  const iron = mat(FR.iron, { roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe(pts, 64), iron);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(WOK_R, 0.03, 8, 72), mat(0x4A4542, { roughness: 0.35, metalness: 0.6 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = wokSurf(WOK_R);
  // A long wooden handle out to the right, on a short iron neck.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 12), iron);
  neck.rotation.z = Math.PI / 2 - 0.15;
  neck.position.set(WOK_R + 0.16, 0.86, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.8, 16), mat(FR.wood, { roughness: 0.6 }));
  handle.rotation.z = Math.PI / 2 - 0.15;
  handle.position.set(WOK_R + 0.74, 0.95, 0);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), mat(0x8E6234, { roughness: 0.6 }));
  cap.position.set(WOK_R + 1.13, 1.01, 0);
  g.add(body, rim, neck, handle, cap);
  return shade(g);
}

// Cast iron ring on short legs, with a ring of small flames under the wok and big flames that
// leap up around the far rim when you toss.
export function burner() {
  const g = new THREE.Group();
  const iron = mat(0x2A2726, { roughness: 0.55, metalness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.06, 8, 48), iron);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.22;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.08, 32), iron);
  base.position.y = 0.04;
  g.add(ring, base);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.08), iron);
    leg.position.set(Math.cos(a) * 0.78, 0.12, Math.sin(a) * 0.78);
    g.add(leg);
  }
  shade(g);
  const flameMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
  const small = new THREE.Group();
  const coneGeo = new THREE.ConeGeometry(0.08, 0.34, 8);
  coneGeo.translate(0, 0.17, 0);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const f = new THREE.Mesh(coneGeo, flameMat(i % 2 ? 0xFF9A3C : 0xFFC94D, 0.85));
    f.position.set(Math.cos(a) * 1.0, 0.04, Math.sin(a) * 1.0);
    small.add(f);
  }
  const big = new THREE.Group();
  const tongue = new THREE.ConeGeometry(0.16, 0.9, 10);
  tongue.translate(0, 0.45, 0);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + 0.25 + (i / 8) * (Math.PI - 0.5);
    for (const [c, s, o] of [[0xFF7A1E, 1, 0.7], [0xFFD45A, 0.55, 0.9]]) {
      const f = new THREE.Mesh(tongue, flameMat(c, o));
      f.position.set(Math.cos(a) * (WOK_R + 0.06), 0.55, Math.sin(a) * (WOK_R + 0.06));
      f.userData.s = s;
      f.userData.k = 0.7 + Math.random() * 0.6;
      f.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      f.renderOrder = 5;
      big.add(f);
    }
  }
  g.add(small, big);
  g.userData = { small, big };
  return g;
}

// Flames follow two numbers: heat (the burner is on) and flare (a toss just happened).
export function flicker(b, heat, flare, now) {
  b.userData.small.children.forEach((f, i) => {
    const s = heat * (0.75 + 0.35 * Math.abs(Math.sin(now / 90 + i * 1.7)));
    f.scale.set(Math.max(0.001, heat), Math.max(0.001, s), Math.max(0.001, heat));
  });
  b.userData.big.children.forEach((f, i) => {
    const s = flare * f.userData.s * f.userData.k * (0.8 + 0.3 * Math.sin(now / 60 + i));
    f.visible = s > 0.02;
    f.scale.set(Math.max(0.001, flare * f.userData.s), Math.max(0.001, s), Math.max(0.001, flare * f.userData.s));
  });
}

// ---------- Small things ----------
export function smallBowl(rim = C.red) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [0.25, 0], [0.3, 0.04], [0.45, 0.22], [0.5, 0.34], [0.47, 0.35], [0.42, 0.22], [0.26, 0.07], [0, 0.06]]),
    mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.014, 8, 48), mat(rim, { roughness: 0.4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.345;
  g.add(body, ring);
  return shade(g);
}
export const smallWall = (r) => (r < 0.26 ? 0.065 : 0.065 + ((Math.min(r, 0.42) - 0.26) / 0.16) * 0.155);

export function board() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 1.2), mat(FR.board, { roughness: 0.75 }));
  top.position.y = 0.06;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.02, 1.22), mat(0xC69A62, { roughness: 0.75 }));
  edge.position.y = 0.01;
  g.add(top, edge);
  return shade(g);
}

// A spring onion along x: a pale bulb with roots, then green pieces that the knife cuts off.
export function springOnion(n, len) {
  const g = new THREE.Group();
  const bulb = new THREE.Group();
  const white = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.4, 16), mat(0xF3F1E4, { roughness: 0.5 }));
  white.rotation.z = Math.PI / 2;
  const end = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), mat(0xECE6D2, { roughness: 0.6 }));
  end.position.x = -0.2;
  bulb.add(white, end);
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 4), mat(0xD9CDB0));
    r.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    r.rotation.y = (Math.random() - 0.5) * 0.9;
    r.position.set(-0.32, (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.06);
    bulb.add(r);
  }
  g.add(bulb);
  const segs = [];
  const pale = new THREE.Color(FR.onionPale), green = new THREE.Color(FR.onion);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const r0 = 0.075 - t * 0.012, r1 = i === n - 1 ? 0.035 : 0.075 - ((i + 1) / (n - 1)) * 0.012;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len * 0.98, 16), mat(pale.clone().lerp(green, Math.min(1, t * 1.6 + 0.15)), { roughness: 0.45 }));
    s.rotation.z = -Math.PI / 2;
    s.position.x = 0.2 + len * (i + 0.5);
    g.add(s);
    segs.push(s);
  }
  g.userData.segs = segs;
  return shade(g);
}

export function cleaver() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.6), mat(FR.steel, { roughness: 0.25, metalness: 0.75 }));
  blade.position.set(0, 0.18, 0);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.6), mat(0x9EA3A8, { roughness: 0.3, metalness: 0.7 }));
  spine.position.set(0, 0.36, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.42, 14), mat(0x5A3520, { roughness: 0.5 }));
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0.3, 0.5);
  g.add(blade, spine, handle);
  return shade(g);
}

export function egg() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), mat(FR.shell, { roughness: 0.55 }));
  m.scale.set(1, 1.25, 1);
  return shade(m);
}
export function shellHalf(top) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2), mat(FR.shell, { roughness: 0.55, side: THREE.DoubleSide }));
  m.scale.set(1, 1.25, 1);
  return shade(m);
}
export function friedEgg() {
  const g = new THREE.Group();
  const white = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.035, 32), mat(FR.eggWhite, { roughness: 0.4 }));
  white.scale.set(1, 1, 0.85);
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(FR.yolk, { roughness: 0.3 }));
  yolk.scale.set(1, 0.7, 1);
  yolk.position.set(0.05, 0.015, -0.03);
  g.add(white, yolk);
  g.userData = { white, yolk };
  return shade(g);
}

export function spatula() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.025, 0.3), mat(0xC99A62, { roughness: 0.6 }));
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.1, 10), mat(0xA8723F, { roughness: 0.6 }));
  handle.rotation.x = -0.9;
  handle.position.set(0, 0.42, 0.62);
  g.add(blade, handle);
  return shade(g);
}

export function soyBottle() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(lathe([[0, 0], [0.22, 0], [0.24, 0.04], [0.24, 0.62], [0.2, 0.74], [0.09, 0.86], [0.08, 1.08], [0, 1.08]], 40), mat(FR.soy, { roughness: 0.12 }));
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.32, 40, 1, true), mat(0xffffff, {
    map: canvasTexture(256, 96, (c, w, h) => {
      c.fillStyle = '#F3E3BF'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#B5241B'; c.fillRect(0, 6, w, 6); c.fillRect(0, h - 12, w, 6);
      c.fillStyle = '#3A1B10'; c.font = '600 44px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('酱油', w * 0.25, h / 2 + 2); c.fillText('酱油', w * 0.75, h / 2 + 2);
    }),
    roughness: 0.5
  }));
  label.position.y = 0.36;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 24), mat(0xD9A441, { roughness: 0.35, metalness: 0.3 }));
  cap.position.y = 1.12;
  g.add(glass, label, cap);
  return shade(g);
}

// A thin dark stream from the bottle to the wok, scaled to its length.
export function stream() {
  const geo = new THREE.CylinderGeometry(0.025, 0.035, 1, 10);
  geo.translate(0, -0.5, 0);
  const m = new THREE.Mesh(geo, mat(FR.soy, { roughness: 0.1 }));
  m.visible = false;
  return m;
}

// A porcelain soup spoon: a deep oval head and a short handle that rises at the back.
export function spoon() {
  const g = new THREE.Group();
  const white = mat(C.porcelain, { roughness: 0.22, side: THREE.DoubleSide });
  const head = new THREE.Mesh(lathe([[0, 0], [0.1, 0.004], [0.17, 0.035], [0.2, 0.09], [0.185, 0.095], [0.155, 0.045], [0.09, 0.016], [0, 0.012]], 32), white);
  head.scale.set(1.35, 1, 1);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.035, 0.1), white);
  handle.position.set(0.47, 0.15, 0);
  handle.rotation.z = 0.3;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.037, 0.102), mat(C.red, { roughness: 0.4 }));
  stripe.position.set(0.62, 0.195, 0);
  stripe.rotation.z = 0.3;
  g.add(head, handle, stripe);
  return shade(g);
}

// ---------- Gas dial ----------
// A knob on a little iron plate with a pointer; userData.knob turns, marks show low to high.
export function gasDial() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.07, 40), mat(0x2E2A28, { roughness: 0.5, metalness: 0.4 }));
  plate.position.y = 0.035;
  g.add(plate);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * 0.75 - (i / 6) * Math.PI * 1.25;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.06 + i * 0.01), mat(i < 3 ? 0x6FA8FF : 0xFF8A2A, { roughness: 0.5 }));
    m.position.set(Math.cos(a) * 0.34, 0.075, -Math.sin(a) * 0.34);
    m.rotation.y = a + Math.PI / 2;
    g.add(m);
  }
  const knob = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.16, 32), mat(0xF3EEE4, { roughness: 0.35 }));
  body.position.y = 0.15;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.36), mat(0xE8E1D4, { roughness: 0.35 }));
  grip.position.y = 0.27;
  const tick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.012, 0.12), mat(C.red, { roughness: 0.4 }));
  tick.position.set(0, 0.325, -0.11);
  knob.add(body, grip, tick);
  // Pointer starts at "off" (pointing left-ish), turns clockwise to "high".
  knob.rotation.y = 0.8;
  g.add(knob);
  g.userData = { knob };
  return shade(g);
}
export const setDial = (dial, t) => { dial.userData.knob.rotation.y = 0.8 - t * 3.0; };

// ---------- Takeaway box ----------
// A white folding pail with a red print. The side flaps stand up as triangles, the front and back
// flaps fold in to a roof between them, and a wire handle swings up over the ridge.
export function takeaway() {
  const g = new THREE.Group();
  const H = 1.3, bot = 1.48, top = 1.66, ridge = 0.62;
  const roof = Math.atan2(ridge, top);
  const tex = canvasTexture(1024, 256, (c, w, h) => {
    c.fillStyle = '#FBF7EE'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#C8281E';
    for (let i = 0; i < 4; i++) {
      const x0 = (i * w) / 4;
      c.fillRect(x0, 16, w / 4, 7); c.fillRect(x0, 30, w / 4, 3);
      c.fillRect(x0, h - 23, w / 4, 7); c.fillRect(x0, h - 33, w / 4, 3);
      c.beginPath(); c.arc(x0 + w / 8, h / 2, 54, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#FBF7EE'; c.font = '600 40px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('炒饭', x0 + w / 8, h / 2 + 2);
      c.fillStyle = '#C8281E';
    }
  });
  const paper = mat(0xffffff, { map: tex, roughness: 0.8, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(top * Math.SQRT2, bot * Math.SQRT2, H, 4, 1, true), paper);
  body.rotation.y = Math.PI / 4;
  body.position.y = H / 2;
  g.add(body);
  const flapMat = mat(0xFBF7EE, { roughness: 0.8, side: THREE.DoubleSide });
  const trim = mat(C.red, { roughness: 0.5 });
  const flaps = [];
  // Side flaps: triangles in the plane of the side wall, upright when shut, leaning out when open.
  for (const sgn of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(-sgn * top, H, 0);
    const shape = new THREE.Shape();
    shape.moveTo(-top, 0); shape.lineTo(top, 0); shape.lineTo(0, ridge); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateY(Math.PI / 2);
    pivot.add(new THREE.Mesh(geo, flapMat));
    pivot.userData = { axis: 'z', open: sgn * 1.35, shut: 0 };
    flaps.push(pivot);
    g.add(pivot);
  }
  // Front and back flaps: they reach the ridge when shut and stand up and out when open.
  const depth = Math.hypot(top, ridge) + 0.02;
  for (const sgn of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0, H, sgn * top);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(top * 2, 0.02, depth), flapMat);
    flap.position.z = -sgn * depth / 2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(top * 2, 0.024, 0.08), trim);
    band.position.z = -sgn * depth * 0.55;
    pivot.add(flap, band);
    pivot.userData = { axis: 'x', open: sgn * 2.05, shut: sgn * roof };
    flaps.push(pivot);
    g.add(pivot);
  }
  // The handle hooks into the two gable tips.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(top, 0.03, 8, 48, Math.PI), mat(0xB8BCC0, { roughness: 0.3, metalness: 0.7 }));
  handle.scale.set(1, 0.45, 1);
  handle.position.y = H + ridge - 0.04;
  g.add(handle);
  g.userData = { flaps, handle, H };
  return shade(g);
}

// 0 = flaps shut, 1 = flaps open.
export function setFlap(pivot, t) {
  const { shut, open } = pivot.userData;
  const a = shut + (open - shut) * t;
  if (pivot.userData.axis === 'x') pivot.rotation.x = a; else pivot.rotation.z = a;
}

// A little heap of rice grains, for the rice chip.
export function riceHeap() {
  const g = new THREE.Group();
  const m = mat(FR.rice, { roughness: 0.55 });
  const geo = new THREE.CapsuleGeometry(0.019, 0.05, 2, 6);
  for (let i = 0; i < 40; i++) {
    const o = new THREE.Mesh(geo, m);
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.16;
    o.position.set(Math.cos(a) * r, (0.16 - r) * 0.5, Math.sin(a) * r);
    o.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    g.add(o);
  }
  return shade(g);
}
