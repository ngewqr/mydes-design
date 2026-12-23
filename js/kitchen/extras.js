// Toppings: once a dish is ready, the cook can add extras to it before eating or gifting.
// Each topping makes one small portion (a single piece or a little cluster) in world units,
// sized for the table (a dumpling is about 0.5 across). A seeded random keeps a portion the same
// when a gift link rebuilds it.
import * as THREE from 'three';

const mats = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o }));
  return mats.get(key);
}
const geo = {
  ball: new THREE.SphereGeometry(1, 14, 10),
  disc: new THREE.CylinderGeometry(1, 1, 1, 22),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(1, 1, 14),
  ring: new THREE.TorusGeometry(1, 0.32, 8, 20),
  thin: new THREE.TorusGeometry(1, 0.14, 6, 22)
};

function mesh(g, color, s, o) {
  const m = new THREE.Mesh(geo[g], mat(color, o));
  if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(...s);
  m.castShadow = true;
  return m;
}
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const flat = (m) => { m.rotation.x = Math.PI / 2; return m; };

function rng(seed) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

// A few copies of one piece spread over a small patch.
function cluster(n, spread, piece, seed) {
  const r = rng(seed), g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread;
    const p = piece(r, i);
    p.position.x += Math.cos(a) * d;
    p.position.z += Math.sin(a) * d;
    p.rotation.y += r() * Math.PI * 2;
    g.add(p);
  }
  return g;
}

const leaf = (color, s) => (r) => {
  const m = mesh('ball', color, [s, s * 0.18, s * 0.55]);
  m.position.y = s * 0.12;
  m.rotation.z = (r() - 0.5) * 0.4;
  return m;
};

export const TOPPINGS = {
  egg: { name: 'Egg', swatch: '#F3B43A', make: () => {
    const g = new THREE.Group();
    g.add(at(mesh('ball', 0xFBF6EA, [0.17, 0.09, 0.12]), 0, 0.03, 0));
    g.add(at(mesh('ball', 0xF2A51F, [0.09, 0.05, 0.07], { roughness: 0.35 }), 0, 0.085, 0));
    return g;
  } },
  eggbits: { name: 'Egg', swatch: '#F6CB45', make: (s) => cluster(7, 0.16, (r) => at(mesh('ball', r() < 0.7 ? 0xF6CB45 : 0xFBF2D9, [0.045, 0.03, 0.04]), 0, 0.02, 0), s) },
  spring: { name: 'Spring onion', swatch: '#6DB33F', make: (s) => cluster(5, 0.15, (r) => at(flat(mesh('ring', r() < 0.5 ? 0x6DB33F : 0xA9D46A, 0.032)), 0, 0.012, 0), s) },
  chili: { name: 'Chilli', swatch: '#D7261E', make: (s) => cluster(4, 0.14, () => {
    const g = new THREE.Group();
    g.add(flat(mesh('ring', 0xD7261E, 0.04)));
    g.add(at(mesh('ball', 0xF2D46B, [0.012, 0.008, 0.012]), 0.012, 0.004, 0));
    g.position.y = 0.014;
    return g;
  }, s) },
  sesame: { name: 'Sesame', swatch: '#EADBB8', make: (s) => cluster(12, 0.17, (r) => at(mesh('ball', r() < 0.2 ? 0x3A2A20 : 0xEADBB8, [0.016, 0.008, 0.026]), 0, 0.008, 0), s) },
  corn: { name: 'Corn', swatch: '#F5C431', make: (s) => cluster(7, 0.13, () => at(mesh('ball', 0xF5C431, [0.03, 0.025, 0.028], { roughness: 0.4 }), 0, 0.02, 0), s) },
  nori: { name: 'Nori', swatch: '#1F2E22', make: () => {
    const m = mesh('box', 0x1F2E22, [0.26, 0.012, 0.3]);
    m.position.y = 0.08;
    m.rotation.x = -0.5;
    return m;
  } },
  kamaboko: { name: 'Fish cake', swatch: '#F28BA8', make: () => {
    const g = new THREE.Group();
    g.add(at(mesh('disc', 0xFBF7F2, [0.1, 0.03, 0.1]), 0, 0.02, 0));
    g.add(at(flat(mesh('thin', 0xEC6F92, 0.055)), 0, 0.037, 0));
    g.add(at(flat(mesh('thin', 0xEC6F92, 0.025)), 0, 0.037, 0));
    return g;
  } },
  tenkasu: { name: 'Tempura bits', swatch: '#E2A548', make: (s) => cluster(8, 0.16, (r) => at(mesh('ball', 0xE2A548, [0.03 + r() * 0.02, 0.025, 0.03]), 0, 0.02, 0), s) },
  coriander: { name: 'Coriander', swatch: '#3E9A3A', make: (s) => cluster(3, 0.12, leaf(0x3E9A3A, 0.07), s) },
  cucumber: { name: 'Cucumber', swatch: '#8CC56A', make: () => {
    const g = new THREE.Group();
    g.add(at(mesh('disc', 0x3F7D2C, [0.1, 0.025, 0.1]), 0, 0.013, 0));
    g.add(at(mesh('disc', 0xCFE8A6, [0.088, 0.027, 0.088]), 0, 0.014, 0));
    return g;
  } },
  shallot: { name: 'Fried shallot', swatch: '#A9652A', make: (s) => cluster(6, 0.14, (r) => at(flat(mesh('thin', r() < 0.5 ? 0xA9652A : 0xC9853A, 0.035)), 0, 0.01, 0), s) },
  roe: { name: 'Fish roe', swatch: '#F26A1B', make: (s) => cluster(14, 0.09, () => at(mesh('ball', 0xF26A1B, 0.022, { roughness: 0.15 }), 0, 0.02, 0), s) },
  mayo: { name: 'Mayo', swatch: '#F6EFD8', make: () => {
    const pts = [];
    for (let i = 0; i <= 24; i++) pts.push(new THREE.Vector3(-0.16 + i / 24 * 0.32, 0.02, Math.sin(i / 24 * Math.PI * 3) * 0.04));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.016, 6), mat(0xF6EFD8, { roughness: 0.3 }));
    m.castShadow = true;
    return m;
  } },
  prawn: { name: 'Prawn', swatch: '#F07B4A', make: () => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.035, 8, 16, Math.PI * 1.3), mat(0xF07B4A));
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.035;
    m.castShadow = true;
    return m;
  } },
  pepperoni: { name: 'Pepperoni', swatch: '#B8322A', make: () => at(mesh('disc', 0xB8322A, [0.1, 0.02, 0.1]), 0, 0.012, 0) },
  olive: { name: 'Olive', swatch: '#26231F', make: (s) => cluster(2, 0.08, () => at(flat(mesh('ring', 0x26231F, 0.035)), 0, 0.012, 0), s) },
  basil: { name: 'Basil', swatch: '#2F8A3A', make: (s) => cluster(2, 0.07, leaf(0x2F8A3A, 0.1), s) },
  mushroom: { name: 'Mushroom', swatch: '#D9C2A3', make: () => {
    const g = new THREE.Group();
    g.add(at(mesh('ball', 0xD9C2A3, [0.08, 0.04, 0.08]), 0, 0.04, 0));
    g.add(at(mesh('disc', 0xEFE3D0, [0.03, 0.05, 0.03]), 0, 0.02, 0));
    return g;
  } },
  cheese: { name: 'Cheese', swatch: '#F4C84A', make: (s) => cluster(9, 0.15, (r) => {
    const m = at(mesh('box', 0xF4C84A, [0.08, 0.014, 0.018]), 0, 0.01, 0);
    m.rotation.y = r() * 3;
    return m;
  }, s) },
  onion: { name: 'Onion', swatch: '#B4648F', make: (s) => cluster(3, 0.1, (r) => at(flat(mesh('thin', r() < 0.5 ? 0xB4648F : 0xF1E3EC, 0.05)), 0, 0.008, 0), s) },
  lime: { name: 'Lime', swatch: '#79B83A', make: () => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16, 1, false, 0, Math.PI), [mat(0x5E9E2A), mat(0xC9E58A), mat(0xC9E58A)]);
    m.rotation.z = Math.PI / 2;
    m.position.y = 0.03;
    m.castShadow = true;
    return m;
  } },
  cream: { name: 'Sour cream', swatch: '#FBF7EE', make: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(at(flat(mesh('ring', 0xFBF7EE, 0.06 - i * 0.017, { roughness: 0.3 })), 0, 0.018 + i * 0.028, 0));
    return g;
  } },
  whip: { name: 'Cream', swatch: '#FFFDF7', make: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) g.add(at(flat(mesh('ring', 0xFFFDF7, 0.075 - i * 0.017, { roughness: 0.3 })), 0, 0.02 + i * 0.032, 0));
    g.add(at(mesh('cone', 0xFFFDF7, [0.025, 0.06, 0.025]), 0, 0.15, 0));
    return g;
  } },
  strawberry: { name: 'Strawberry', swatch: '#E0303A', make: () => {
    const g = new THREE.Group();
    const b = at(mesh('cone', 0xE0303A, [0.065, 0.13, 0.065], { roughness: 0.35 }), 0, 0.065, 0);
    b.rotation.x = Math.PI;
    g.add(b, at(mesh('ball', 0x3F8F2F, [0.06, 0.015, 0.06]), 0, 0.13, 0));
    return g;
  } },
  blueberry: { name: 'Blueberry', swatch: '#3B4E9A', make: (s) => cluster(3, 0.08, () => at(mesh('ball', 0x34437F, 0.04, { roughness: 0.3 }), 0, 0.04, 0), s) },
  banana: { name: 'Banana', swatch: '#F3E3A0', make: (s) => cluster(2, 0.08, () => at(mesh('disc', 0xF3E3A0, [0.07, 0.025, 0.07]), 0, 0.013, 0), s) },
  butter: { name: 'Butter', swatch: '#F7DC6F', make: () => at(mesh('box', 0xF7DC6F, [0.12, 0.05, 0.1], { roughness: 0.3 }), 0, 0.025, 0) },
  choc: { name: 'Choc chips', swatch: '#4A2A18', make: (s) => cluster(7, 0.14, () => at(mesh('cone', 0x4A2A18, [0.025, 0.035, 0.025]), 0, 0.017, 0), s) },
  pickle: { name: 'Pickle', swatch: '#7FA33A', make: () => {
    const g = new THREE.Group();
    g.add(at(mesh('disc', 0x4E7A22, [0.08, 0.02, 0.08]), 0, 0.01, 0));
    g.add(at(mesh('disc', 0xA6C25A, [0.065, 0.022, 0.065]), 0, 0.011, 0));
    return g;
  } },
  jalapeno: { name: 'Jalapeño', swatch: '#3F8A2A', make: (s) => cluster(3, 0.1, () => at(flat(mesh('ring', 0x3F8A2A, 0.04)), 0, 0.014, 0), s) },
  ketchup: { name: 'Ketchup', swatch: '#C42A1E', make: () => at(mesh('ball', 0xC42A1E, [0.07, 0.025, 0.07], { roughness: 0.2 }), 0, 0.012, 0) },
  bacon: { name: 'Bacon', swatch: '#B5503A', make: () => {
    const pts = [];
    for (let i = 0; i <= 16; i++) pts.push(new THREE.Vector3(-0.14 + i / 16 * 0.28, 0.02 + Math.sin(i / 16 * Math.PI * 3) * 0.015, 0));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 4), mat(0xB5503A));
    m.scale.z = 1.8;
    m.castShadow = true;
    return m;
  } },
  candle: { name: 'Candle', swatch: '#7BB8E8', make: (s) => {
    const r = rng(s), g = new THREE.Group();
    const c = [0x7BB8E8, 0xF59AB8, 0xF5D36B, 0x9BD7A0][Math.floor(r() * 4)];
    g.add(at(mesh('disc', c, [0.022, 0.24, 0.022]), 0, 0.12, 0));
    g.add(at(mesh('ball', 0xFFC24A, [0.022, 0.05, 0.022], { emissive: 0xFF9A1A, emissiveIntensity: 1.4 }), 0, 0.29, 0));
    return g;
  } },
  cherry: { name: 'Cherry', swatch: '#B3102A', make: () => {
    const g = new THREE.Group();
    g.add(at(mesh('ball', 0xB3102A, 0.055, { roughness: 0.2 }), 0, 0.055, 0));
    const st = at(mesh('disc', 0x5A3A1A, [0.006, 0.09, 0.006]), 0.015, 0.14, 0);
    st.rotation.z = -0.35;
    g.add(st);
    return g;
  } },
  sprinkles: { name: 'Sprinkles', swatch: '#F28BB5', make: (s) => cluster(12, 0.17, (r) => {
    const m = at(mesh('disc', [0xF28BB5, 0x7BC6E8, 0xF5D36B, 0x9BD77A, 0xFFFFFF][Math.floor(r() * 5)], [0.008, 0.04, 0.008]), 0, 0.009, 0);
    m.rotation.z = Math.PI / 2;
    return m;
  }, s) }
};

// What each dish offers, in tray order.
export const MENU = {
  dumplings: ['chili', 'spring', 'sesame', 'coriander', 'shallot'],
  ramen: ['egg', 'spring', 'corn', 'nori', 'chili', 'sesame'],
  udon: ['spring', 'tenkasu', 'kamaboko', 'nori', 'chili'],
  chickenrice: ['chili', 'coriander', 'cucumber', 'shallot', 'spring'],
  sushi: ['roe', 'sesame', 'mayo', 'spring', 'chili'],
  friedrice: ['eggbits', 'spring', 'prawn', 'chili', 'shallot'],
  pizza: ['pepperoni', 'olive', 'basil', 'mushroom', 'cheese', 'chili'],
  tacos: ['cheese', 'cream', 'lime', 'onion', 'coriander', 'chili'],
  pancakes: ['strawberry', 'blueberry', 'banana', 'butter', 'choc', 'whip'],
  burger: ['pickle', 'jalapeno', 'bacon', 'ketchup', 'sesame'],
  cake: ['candle', 'strawberry', 'cherry', 'sprinkles', 'whip', 'choc']
};

// Every topping id, in a fixed order, so a gift link can name one by number.
export const IDS = Object.keys(TOPPINGS);
