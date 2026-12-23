// Props and food for Hainanese chicken rice, built from simple shapes like the rest of the kitchen.
// Sizes are in table units; the whole chicken is about two units long before it is scaled down.
import * as THREE from 'three';
import { C, mat } from './models.js';

export const CR = {
  raw: 0xF0C2AA,
  poached: 0xF6E7C2,
  meat: 0xF8F1E4,
  skin: 0xF3DFA6,
  glazed: 0xE7BD72,
  rice: 0xF7F3EA,
  golden: 0xE8C277,
  broth: 0xE9C873,
  pot: 0xB8452E,
  clay: 0x8A4529,
  board: 0xCFA068,
  pandan: 0x3F8C3A,
  onion: 0x79A852,
  cucumber: 0x4E8A3C,
  cuke: 0xDDEBB8,
  chilli: 0xD2381E,
  gingerPaste: 0xE6C45E,
  soy: 0x2A140A,
  steel: 0xD9DDE0
};

function shade(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return obj;
}

const lathe = (pts, segs = 56) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

// A whole poached chicken lying breast up, neck end towards -x and drumsticks towards +x. One shared
// skin material, so the colour can shift from raw pink to pale and silky as it cooks. It spans
// x -1.0 to 1.38 at scale 1.
export function chicken() {
  const g = new THREE.Group();
  const skin = mat(CR.raw, { roughness: 0.7 });
  const bone = mat(0xF3ECDF, { roughness: 0.5 });
  const add = (geo, x, y, z, sx = 1, sy = 1, sz = 1, m = skin) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    g.add(o);
    return o;
  };
  const ball = new THREE.SphereGeometry(0.5, 32, 20);
  add(ball, 0, 0.32, 0, 2.0, 1.05, 1.5);
  for (const s of [-1, 1]) {
    // Breast lobes either side of the breastbone.
    add(ball, -0.12, 0.56, s * 0.2, 1.35, 0.6, 0.62);
    // Thigh, drumstick and its bone tip.
    add(ball, 0.48, 0.36, s * 0.55, 0.95, 0.72, 0.68);
    const leg = add(new THREE.CapsuleGeometry(0.13, 0.42, 6, 14), 0.95, 0.5, s * 0.3);
    leg.rotation.set(s * 0.18, 0, -1.25);
    add(new THREE.SphereGeometry(0.085, 14, 10), 1.3, 0.62, s * 0.24, 1, 1, 1, bone);
    // Wings tucked along the sides.
    const wing = add(ball, -0.5, 0.3, s * 0.7, 0.85, 0.34, 0.4);
    wing.rotation.y = s * 0.3;
  }
  g.userData.skin = skin;
  return shade(g);
}

// A deep enamel pot with golden broth, ginger slices and spring onion knots floating.
// Things the cook can drop in the broth: ginger slices, spring onion and garlic float on top.
export function gingerSlice() {
  const gi = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.025, 16), mat(C.ginger, { roughness: 0.6 }));
  gi.scale.set(1, 1, 0.75);
  return shade(gi);
}
export function onionKnot() {
  const on = new THREE.Group();
  const green = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.42, 4, 10), mat(CR.onion, { roughness: 0.55 }));
  green.rotation.z = Math.PI / 2;
  const white = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 10), mat(0xF1F2DE, { roughness: 0.5 }));
  white.rotation.z = Math.PI / 2;
  white.position.x = 0.3;
  on.add(green, white);
  return shade(on);
}
export function garlicClove() {
  const g = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), mat(0xF4EEDC, { roughness: 0.55 }));
  g.scale.set(1, 0.75, 1.45);
  return shade(g);
}

export function stockPot(r = 1.2, bare = false) {
  const g = new THREE.Group();
  const enamel = mat(CR.pot, { roughness: 0.35, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.02], [r * 0.95, 0], [r, 0.08], [r, 0.82], [r * 1.04, 0.86], [r * 0.97, 0.88], [r * 0.95, 0.84], [r * 0.95, 0.12], [0, 0.1]]), enamel);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.03, 8, 64), mat(0xF2E6D2, { roughness: 0.3 }));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.87;
  g.add(body, lip);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 20, Math.PI), mat(0x3A2A22, { roughness: 0.5 }));
    h.position.set(s * (r + 0.02), 0.7, 0);
    h.rotation.set(Math.PI / 2, 0, -s * Math.PI / 2);
    g.add(h);
  }
  const broth = new THREE.Mesh(new THREE.CircleGeometry(r * 0.94, 56), mat(CR.broth, { roughness: 0.08, transparent: true, opacity: 0.9 }));
  broth.rotation.x = -Math.PI / 2;
  broth.position.y = 0.66;
  g.add(broth);
  const floats = new THREE.Group();
  if (!bare) {
    for (let i = 0; i < 6; i++) {
      const gi = gingerSlice();
      const a = i * 1.1 + 0.3, d = 0.45 + (i % 3) * 0.17;
      gi.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      floats.add(gi);
    }
    for (let i = 0; i < 4; i++) {
      const on = onionKnot();
      const a = i * 1.7 + 1.0, d = 0.6 + (i % 2) * 0.12;
      on.position.set(Math.cos(a) * d, 0.01, Math.sin(a) * d);
      on.rotation.y = a + 1.2;
      floats.add(on);
    }
  }
  floats.position.y = 0.68;
  g.add(floats);
  // Bubbles that rise to the surface while it simmers.
  const bubbles = new THREE.Group();
  const bgeo = new THREE.SphereGeometry(0.05, 10, 8);
  const bmat = mat(0xFFF3CC, { roughness: 0.1, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 14; i++) {
    const b = new THREE.Mesh(bgeo, bmat);
    b.visible = false;
    bubbles.add(b);
  }
  bubbles.position.y = 0.67;
  g.add(bubbles);
  g.userData = { r, broth, floats, bubbles };
  return shade(g);
}

// A glass bowl of iced water with a few cubes.
export function iceBowl(r = 1.0) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(lathe([[0, 0.02], [r * 0.5, 0], [r * 0.56, 0.05], [r * 0.9, 0.4], [r, 0.62], [r * 0.96, 0.63], [r * 0.86, 0.4], [r * 0.52, 0.1], [0, 0.08]]),
    mat(0xE6F1F3, { roughness: 0.08, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  const water = new THREE.Mesh(new THREE.CircleGeometry(r * 0.9, 48), mat(0xAED6DF, { roughness: 0.05, transparent: true, opacity: 0.75 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.48;
  g.add(glass, water);
  const ice = new THREE.Group();
  const geo = new THREE.BoxGeometry(0.24, 0.2, 0.24);
  const im = mat(0xF4FBFD, { roughness: 0.15, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Mesh(geo, im);
    const a = i * 0.9 + 0.4, d = 0.35 + (i % 3) * 0.17;
    c.position.set(Math.cos(a) * d, 0.5, Math.sin(a) * d);
    c.rotation.set(Math.random(), Math.random() * 3, Math.random());
    c.userData.home = c.position.clone();
    ice.add(c);
  }
  g.add(ice);
  g.userData = { r, water, ice };
  return shade(g);
}

// A clay pot of rice. The grains share one material so they can turn glossy gold together.
export function ricePot(r = 1.05) {
  const g = new THREE.Group();
  const clay = mat(CR.clay, { roughness: 0.55, side: THREE.DoubleSide });
  const body = new THREE.Mesh(lathe([[0, 0.02], [r * 0.7, 0], [r * 0.9, 0.12], [r, 0.38], [r * 0.96, 0.62], [r * 0.99, 0.66], [r * 0.93, 0.66], [r * 0.9, 0.4], [r * 0.7, 0.14], [0, 0.12]]), clay);
  const band = new THREE.Mesh(new THREE.TorusGeometry(r * 0.97, 0.035, 8, 64), mat(0x4A2416, { roughness: 0.5 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.64;
  g.add(body, band);
  const riceMat = mat(CR.rice, { roughness: 0.85 });
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.8, 0.12, 48), riceMat);
  bed.position.y = 0.48;
  g.add(bed);
  const N = 260;
  const grains = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.028, 0.07, 3, 6), riceMat, N);
  const o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.84;
    o.position.set(Math.cos(a) * d, 0.555 + Math.random() * 0.03, Math.sin(a) * d);
    o.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.6, Math.random() * 3, Math.random() * 3);
    o.updateMatrix();
    grains.setMatrixAt(i, o.matrix);
  }
  const spin = new THREE.Group();
  spin.add(grains);
  g.add(spin);
  // Stock poured in rises over the grains; cooking soaks it up.
  const water = new THREE.Mesh(new THREE.CircleGeometry(r * 0.93, 48), mat(0xE7CF8E, { roughness: 0.05, transparent: true, opacity: 0.72 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.56;
  water.visible = false;
  g.add(water);
  g.userData = { r, riceMat, spin, bed, water };
  return shade(g);
}

// Two pandan leaves laid across each other on top of the rice.
export function pandan() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.8, 0);
  shape.quadraticCurveTo(-0.2, 0.13, 0.75, 0.02);
  shape.lineTo(0.8, 0);
  shape.lineTo(0.75, -0.02);
  shape.quadraticCurveTo(-0.2, -0.13, -0.8, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: false });
  const m = mat(CR.pandan, { roughness: 0.4, side: THREE.DoubleSide });
  for (const [ry, y] of [[0.55, 0], [-0.6, 0.02]]) {
    const leaf = new THREE.Mesh(geo, m);
    leaf.rotation.set(-Math.PI / 2, 0, ry);
    leaf.position.y = y;
    g.add(leaf);
  }
  return shade(g);
}

export function board(r = 1.0) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.98, 0.14, 56), mat(CR.board, { roughness: 0.75 }));
  top.position.y = 0.07;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.985, 0.02, 6, 56), mat(0xA97C47, { roughness: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  g.add(top, ring);
  g.userData.r = r;
  return shade(g);
}

export function cleaver() {
  const g = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.7), mat(CR.steel, { roughness: 0.25, metalness: 0.65 }));
  blade.position.set(0, 0.21, 0);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.7), mat(0xA6ABAE, { roughness: 0.3, metalness: 0.6 }));
  spine.position.set(0, 0.42, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.5, 14), mat(0x4A2A18, { roughness: 0.45 }));
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0.36, 0.58);
  g.add(blade, spine, handle);
  return shade(g);
}

// A soft-edged slab: a rounded rectangle w (x) by l (z), h tall, sitting on y = 0.
function slab(w, l, h, r) {
  const s = new THREE.Shape();
  const x = w / 2 - r, z = l / 2 - r;
  s.moveTo(-x, -l / 2);
  s.lineTo(x, -l / 2); s.quadraticCurveTo(w / 2, -l / 2, w / 2, -z);
  s.lineTo(w / 2, z); s.quadraticCurveTo(w / 2, l / 2, x, l / 2);
  s.lineTo(-x, l / 2); s.quadraticCurveTo(-w / 2, l / 2, -w / 2, z);
  s.lineTo(-w / 2, -z); s.quadraticCurveTo(-w / 2, -l / 2, -x, -l / 2);
  const b = Math.min(0.025, h / 3);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 4 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, h - b, 0);
  return geo;
}

// One slice of poached chicken: white meat under a band of pale skin. Each slice has its own skin
// material so the sauce can glaze them one by one.
export function slice() {
  const g = new THREE.Group();
  const meat = new THREE.Mesh(slab(0.24, 0.6, 0.13, 0.06), mat(CR.meat, { roughness: 0.75 }));
  const skinMat = mat(CR.poached, { roughness: 0.45 });
  const skin = new THREE.Mesh(slab(0.25, 0.62, 0.05, 0.07), skinMat);
  skin.position.y = 0.11;
  g.add(meat, skin);
  // Sesame seeds and spring onion that appear with the drizzle.
  const top = new THREE.Group();
  const seed = new THREE.SphereGeometry(0.018, 6, 4);
  const sm = mat(0xF6EBD2, { roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(seed, sm);
    s.scale.set(1, 0.5, 1.6);
    s.position.set((Math.random() - 0.5) * 0.14, 0.165, (Math.random() - 0.5) * 0.42);
    top.add(s);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.014, 6, 12), mat(CR.onion, { roughness: 0.5 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0.02, 0.17, (Math.random() - 0.5) * 0.25);
  top.add(ring);
  top.visible = false;
  g.add(top);
  g.userData = { skinMat, top };
  return shade(g);
}

export function cucumber() {
  const g = new THREE.Group();
  const rind = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 24), mat(CR.cucumber, { roughness: 0.5 }));
  const flesh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.045, 24), mat(CR.cuke, { roughness: 0.45 }));
  const seeds = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.048, 16), mat(0xC9DC98, { roughness: 0.5 }));
  g.add(rind, flesh, seeds);
  return shade(g);
}

// A small porcelain jug of soy and sesame oil, spout towards -x.
export function jug() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0], [0.22, 0], [0.27, 0.12], [0.26, 0.36], [0.2, 0.48], [0.21, 0.52], [0, 0.52]], 40), mat(C.porcelain, { roughness: 0.25 }));
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 12, 1, true), mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  spout.rotation.z = Math.PI / 2 + 0.5;
  spout.position.set(-0.28, 0.44, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 20, Math.PI), mat(C.porcelain, { roughness: 0.25 }));
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.26, 0.3, 0);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.014, 6, 40), mat(C.red, { roughness: 0.4 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.3;
  g.add(body, spout, handle, band);
  return shade(g);
}

export function drop() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(0x6A3412, { roughness: 0.1 }));
  m.scale.set(1, 1.4, 1);
  return m;
}

// A small sauce dish: chilli and ginger are soft mounds, dark soy is a pool.
export function sauceDish(kind) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(lathe([[0, 0.01], [0.24, 0], [0.28, 0.04], [0.4, 0.17], [0.38, 0.18], [0.26, 0.07], [0, 0.06]]), mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.01, 6, 40), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.175;
  g.add(body, rim);
  const fill = new THREE.Group();
  if (kind === 'soy') {
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.25, 0.02, 32), mat(CR.soy, { roughness: 0.08 }));
    pool.position.y = 0.12;
    fill.add(pool);
  } else {
    const col = kind === 'chilli' ? CR.chilli : CR.gingerPaste;
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 12), mat(col, { roughness: kind === 'chilli' ? 0.35 : 0.7 }));
    mound.scale.set(1, 0.36, 1);
    mound.position.y = 0.1;
    fill.add(mound);
    const fleck = new THREE.SphereGeometry(0.022, 6, 4);
    const fm = mat(kind === 'chilli' ? 0xF2D27A : 0xB9A45E, { roughness: 0.5 });
    for (let i = 0; i < 9; i++) {
      const f = new THREE.Mesh(fleck, fm);
      const a = i * 2.4, d = 0.05 + (i % 4) * 0.045;
      f.position.set(Math.cos(a) * d, 0.18 - d * 0.35, Math.sin(a) * d);
      fill.add(f);
    }
  }
  fill.visible = false;
  g.add(fill);
  g.userData = { fill, kind };
  return shade(g);
}

// A bowl with a dome of golden rice. `dome` shrinks as you eat.
export function riceBowl(riceMat) {
  const g = new THREE.Group();
  const r = 0.6;
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.24, 0], [0.28, 0.04], [r * 0.85, 0.24], [r, 0.42], [r * 0.95, 0.43], [r * 0.8, 0.25], [0.26, 0.08], [0, 0.07]]),
    mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.975, 0.014, 8, 48), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.425;
  g.add(body, rim);
  const m = riceMat || mat(CR.golden, { roughness: 0.38 });
  const dome = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m);
  core.scale.set(1, 0.7, 1);
  dome.add(core);
  const N = 90;
  const grains = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.026, 0.06, 3, 6), m, N);
  const o = new THREE.Object3D();
  const n = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, el = Math.acos(Math.random() * 0.95);
    n.set(Math.sin(el) * Math.cos(a), Math.cos(el), Math.sin(el) * Math.sin(a));
    o.position.set(n.x * 0.5, n.y * 0.35, n.z * 0.5);
    o.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    o.updateMatrix();
    grains.setMatrixAt(i, o.matrix);
  }
  dome.add(grains);
  dome.position.y = 0.3;
  g.add(dome);
  g.userData = { dome, riceMat: m };
  return shade(g);
}

// A small bowl of clear chicken soup with spring onion rings.
export function soupBowl() {
  const g = new THREE.Group();
  const r = 0.5;
  const body = new THREE.Mesh(lathe([[0, 0.02], [0.2, 0], [0.24, 0.04], [r * 0.85, 0.22], [r, 0.36], [r * 0.95, 0.37], [r * 0.8, 0.23], [0.22, 0.08], [0, 0.07]]),
    mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.975, 0.012, 8, 48), mat(C.red, { roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.365;
  const soup = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 40), mat(0xEBCF86, { roughness: 0.05, transparent: true, opacity: 0.85 }));
  soup.rotation.x = -Math.PI / 2;
  soup.position.y = 0.3;
  g.add(body, rim, soup);
  const rm = mat(CR.onion, { roughness: 0.5 });
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.013, 6, 12), rm);
    ring.rotation.x = Math.PI / 2;
    const a = i * 1.9, d = 0.08 + (i % 3) * 0.08;
    ring.position.set(Math.cos(a) * d, 0.31, Math.sin(a) * d);
    g.add(ring);
  }
  return shade(g);
}

// A porcelain soup spoon, handle towards +x.
export function spoon() {
  const g = new THREE.Group();
  const m = mat(C.porcelain, { roughness: 0.25, side: THREE.DoubleSide });
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m);
  cup.scale.set(1.25, 0.45, 0.85);
  cup.position.y = 0.1;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.035, 0.09), m);
  handle.position.set(0.42, 0.14, 0);
  handle.rotation.z = 0.25;
  const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 12), mat(C.red, { roughness: 0.4 }));
  dot.position.set(0.6, 0.2, 0);
  dot.rotation.z = 0.25;
  g.add(cup, handle, dot);
  return shade(g);
}

// A domed silver cloche that sits over the plate, and the string that ties it.
export function cloche(r = 1.5, h = 0.9) {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xE4E1DA, { roughness: 0.22, metalness: 0.55, side: THREE.DoubleSide }));
  dome.scale.y = h / r;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 8, 72), mat(0xC9C4B8, { roughness: 0.3, metalness: 0.5 }));
  lip.rotation.x = Math.PI / 2;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), mat(C.gold, { roughness: 0.3, metalness: 0.5 }));
  knob.scale.y = 0.8;
  knob.position.y = h + 0.08;
  g.add(dome, lip, knob);
  g.userData = { r, h };
  return shade(g);
}

export function clocheString(r = 1.5, h = 0.9) {
  const g = new THREE.Group();
  const m = mat(0xC9A877, { roughness: 0.8 });
  const R = r * 1.02;
  for (const a of [0.4, 0.4 + Math.PI / 2]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.025, 6, 64, Math.PI), m);
    arc.scale.set(1, (h * 1.03) / R, 1);
    arc.rotation.y = a;
    g.add(arc);
  }
  const red = mat(C.red, { roughness: 0.45 });
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 28), red);
    bow.scale.set(1.3, 0.8, 1);
    bow.position.set(s * 0.22, h + 0.22, 0);
    bow.rotation.set(0, 0, s * 0.3);
    g.add(bow);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), red);
  knot.position.y = h + 0.2;
  g.add(knot);
  return shade(g);
}

// A handful of chopped aromatics fried with the rice: garlic, shallot or ginger bits.
const BIT = { garlic: [0xF2E8C8, 0.05], shallot: [0xB8607A, 0.045], ginger: [0xE6C866, 0.045] };
export function riceBits(kind, n = 12, spread = 0.8) {
  const g = new THREE.Group();
  const [col, size] = BIT[kind];
  const m = mat(col, { roughness: 0.5 });
  const geo = kind === 'shallot' ? new THREE.TorusGeometry(size, size * 0.35, 6, 12) : new THREE.BoxGeometry(size, size * 0.7, size);
  for (let i = 0; i < n; i++) {
    const b = new THREE.Mesh(geo, m);
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * spread;
    b.position.set(Math.cos(a) * d, 0.58 + Math.random() * 0.02, Math.sin(a) * d);
    b.rotation.set(kind === 'shallot' ? Math.PI / 2 + (Math.random() - 0.5) * 0.5 : Math.random() * 3, Math.random() * 3, Math.random() * 3);
    g.add(b);
  }
  g.userData.mat = m;
  return shade(g);
}

// Toppings scattered over one slice of chicken (local to the slice).
const TOP = { sesame: 0xF6EBD2, onion: CR.onion, coriander: 0x4F8F3A, shallot: 0xB4703A, chilli: CR.chilli };
export function sliceTop(kind, n = 4) {
  const g = new THREE.Group();
  const m = mat(TOP[kind], { roughness: 0.5, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    let o;
    if (kind === 'sesame') { o = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), m); o.scale.set(1, 0.5, 1.6); }
    else if (kind === 'onion' || kind === 'chilli') { o = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.014, 6, 12), m); o.rotation.x = Math.PI / 2; }
    else if (kind === 'coriander') { o = new THREE.Mesh(new THREE.CircleGeometry(0.05, 7), m); o.rotation.x = -Math.PI / 2; o.scale.set(1, 0.8, 1); }
    else { o = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.012, 5, 10, Math.PI * 1.4), m); o.rotation.set(Math.PI / 2, 0, Math.random() * 3); }
    o.position.set((Math.random() - 0.5) * 0.16, 0.168 + Math.random() * 0.01, (Math.random() - 0.5) * 0.46);
    if (kind !== 'onion' && kind !== 'chilli' && kind !== 'shallot') o.rotation.z = Math.random() * 3;
    g.add(o);
  }
  return shade(g);
}

// A pool of soy and sesame oil on the plate, under the chicken; it spreads as more is poured.
export function soyPool() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mat(0x4A2210, { roughness: 0.06, transparent: true, opacity: 0.85 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.075;
  m.scale.setScalar(0.001);
  m.receiveShadow = true;
  return m;
}

// A clay lid for the rice pot, with a little knob.
export function riceLid(r = 1.05) {
  const g = new THREE.Group();
  const m = mat(CR.clay, { roughness: 0.55 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), m);
  dome.scale.y = 0.28;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10), mat(0x4A2416, { roughness: 0.5 }));
  knob.scale.y = 0.7;
  knob.position.y = r * 0.28 + 0.05;
  g.add(dome, knob);
  return shade(g);
}

// A dark crust ring where rice with too little water caught on the bottom of the pot.
export function crust(r = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.6, r * 0.93, 40), mat(0x5A3014, { roughness: 0.9 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.575;
  return m;
}
