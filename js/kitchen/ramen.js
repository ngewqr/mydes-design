// Japanese ramen, cooked like the real thing: season the bowl with as much tare as you like, pour
// the broth (too much and it spills over), boil the noodles in real time (too long and they go
// mushy), then pile on whatever toppings and garnish you fancy. Each step has its words, pointer
// handlers and, except while something is on the heat, a skip.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as RM from './ramen-models.js';
import { TOPPINGS as EXTRA } from './extras.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lerp = (a, b, t) => a + (b - a) * t;
const POT = V(0, 0, -1.55);   // the pot of water boils at the back the whole time
const BOWL = V(0, 0, 1.1);
const BLOCK = V(1.85, 0, -0.2); // the noodle block waits on a little board at the side
const LEVEL = 0.56;           // broth surface in the nicely made bowl
const RIM = 0.8;              // the bowl's rim
const SPILL = 0.78;           // broth this high runs over the rim
const RISE = 0.09;            // the noodles lift the broth this much when they go in
const IN_POT = 0.3;           // noodle group height while in the pot
const brothY = (v) => 0.14 + 0.4 * v; // broth surface for an amount poured
const easeIn = ease.in || ((t) => t * t * t);

const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);

// Where the noodles sit in the bowl: three bundles, each eaten in one bite.
const BUNDLES = [V(-0.26, 0, -0.22), V(0.26, 0, -0.1), V(0, 0, 0.3)];

// The nicely made bowl (gift links and the menu picture): where each topping sits, bowl-relative.
const CLASSIC = [
  { kind: 'egg', to: [0.62, 0.62, 0.22], rot: [0.32, 0.5, 0.12] },
  { kind: 'egg', to: [0.72, 0.62, -0.28], rot: [0.28, -0.35, 0.1] },
  { kind: 'pork', to: [-0.6, 0.63, 0.3], rot: [0.22, 0, -0.18] },
  { kind: 'pork', to: [-0.7, 0.62, -0.25], rot: [0.12, 0, -0.26] },
  { kind: 'nori', to: [-0.08, 0.36, -0.74], rot: [-0.26, 0.08, 0] },
  { kind: 'naruto', to: [0.26, 0.6, 0.66], rot: [0.25, 0.3, 0] }
];

// Tare, the seasoning that goes in the bowl first. Each spoonful tints the broth.
const TARE = [
  { id: 'tonkotsu', name: 'Tonkotsu', swatch: '#EEDCB4', color: 0xF2E0BA },
  { id: 'shoyu', name: 'Shoyu', swatch: '#8E5226', color: 0xA8642F },
  { id: 'miso', name: 'Miso', swatch: '#C98A45', color: 0xD09048 },
  { id: 'shio', name: 'Salt', swatch: '#F2E6C4', color: 0xF0DDA6 }
];
const PLAIN = 0xE9E4D4;
const DONE = { id: 'done', name: "That's it", swatch: '#3E7B4F' };

// What can go on top. Tap a chip again for another piece.
const TOPS = [
  { id: 'egg', name: 'Egg', swatch: '#F29A1F', rot: [0.3, 0, 0.1] },
  { id: 'pork', name: 'Chashu', swatch: '#D9A27A', rot: [0.18, 0, -0.2] },
  { id: 'nori', name: 'Nori', swatch: '#1F2B22' },
  { id: 'naruto', name: 'Naruto', swatch: '#F4D9DF', rot: [0.25, 0, 0] },
  { id: 'corn', name: 'Corn', swatch: '#F5C431', rot: [0, 0, 0] },
  { id: 'menma', name: 'Bamboo', swatch: '#C9A25A', rot: [0.1, 0, 0] }
];
const make = (kind, seed = 3) => {
  if (kind === 'egg') return RM.eggHalf();
  if (kind === 'pork') return RM.porkSlice();
  if (kind === 'nori') return RM.nori();
  if (kind === 'naruto') return RM.naruto();
  if (kind === 'menma') return RM.menma();
  const c = EXTRA.corn.make(seed);
  c.scale.setScalar(2.4);
  const g = new THREE.Group();
  g.add(c);
  return g;
};

// What can be sprinkled on last.
const GARNISH = [
  { id: 'onion', name: 'Spring onion', swatch: '#6FAE3E', make: (s) => EXTRA.spring.make(s) },
  { id: 'sesame', name: 'Sesame', swatch: '#EADBB8', make: (s) => EXTRA.sesame.make(s) },
  { id: 'chili', name: 'Chilli', swatch: '#D7261E', make: (s) => EXTRA.chili.make(s) }
];

const C_RAW = new THREE.Color(RM.R.noodle), C_COOKED = new THREE.Color(RM.R.cooked), C_MUSHY = new THREE.Color(0xDCD6C4);
const C_WATER = new THREE.Color(RM.R.water), C_CLOUDY = new THREE.Color(RM.R.cloudy), C_MURKY = new THREE.Color(0xD6CDB2);

// The broth colour from the tare spooned in: an even mix, darker the more there is.
function brothColor(tare) {
  if (!tare || !tare.length) return new THREE.Color(PLAIN);
  const c = new THREE.Color(0, 0, 0);
  for (const id of tare) c.add(new THREE.Color(TARE.find((t) => t.id === id).color));
  c.multiplyScalar(1 / tare.length);
  return c.lerp(new THREE.Color(0x6E3E1C), Math.min(0.5, Math.max(0, tare.length - 3) * 0.13));
}

// ---------- Noodle strands ----------
// Every strand knows three poses: packed in the block, loose in the pot, and piled in the bowl.
function buildNoodles(d) {
  const geo = RM.strandGeometry();
  d.noodleMat = RM.noodleMaterial();
  d.noodles = new THREE.Group();
  d.bundles = BUNDLES.map((c) => { const b = new THREE.Group(); b.userData.nest = c.clone(); d.noodles.add(b); return b; });
  d.strands = [];
  const per = [0, 0, 0];
  for (let L = 0; L < 5; L++) for (let j = 0; j < 8; j++) {
    const i = L * 8 + j, bi = i % 3, s = new THREE.Mesh(geo, d.noodleMat);
    s.castShadow = s.receiveShadow = true;
    const off = -0.39 + j * 0.111 + rand(-0.01, 0.01);
    const y = 0.05 + L * 0.058;
    const block = L % 2 ? { p: V(off, y, 0), rx: 0, ry: Math.PI / 2, rz: 0, sx: 0.86 } : { p: V(0, y, off), rx: 0, ry: 0, rz: 0, sx: 0.86 };
    const a = rand(0, Math.PI * 2), r = rand(0.12, 0.55);
    const loose = { p: V(Math.cos(a) * r, 0.25 + rand(0, 0.04), Math.sin(a) * r), rx: rand(-0.1, 0.1), ry: -a + Math.PI / 2 + rand(-0.4, 0.4), rz: rand(-0.15, 0.15), sx: 1.25 };
    const n = per[bi]++;
    const na = rand(0, Math.PI * 2), nr = rand(0, 0.26);
    const nest = { p: V(Math.cos(na) * nr, 0.3 + n * 0.029, Math.sin(na) * nr), rx: rand(-0.15, 0.15), ry: rand(0, Math.PI * 2), rz: rand(-0.2, 0.2), sx: 0.95 };
    s.userData = { block, loose, nest };
    d.bundles[bi].add(s);
    d.strands.push(s);
  }
}

// Moves every strand between two poses (0 = from, 1 = to). Overcooked strands stay swollen.
function pose(d, from, to, t) {
  const sw = d.swell || 1;
  for (const s of d.strands) {
    const a = s.userData[from], b = s.userData[to];
    s.position.lerpVectors(a.p, b.p, t);
    s.rotation.set(lerp(a.rx, b.rx, t), lerp(a.ry, b.ry, t), lerp(a.rz, b.rz, t));
    s.scale.set(lerp(a.sx, b.sx, t), sw, sw);
  }
  for (const b of d.bundles) {
    const pa = from === 'nest' ? b.userData.nest : V(0, 0, 0), pb = to === 'nest' ? b.userData.nest : V(0, 0, 0);
    b.position.lerpVectors(pa, pb, t);
  }
}

// Bubbles swell and pop, and steam rises, while the water is on the boil.
function boil(d) {
  const { bubbles, water } = d.pot.userData;
  d.boil = (dt) => {
    for (const b of bubbles) {
      if (b.userData.age >= 1) {
        if (Math.random() < dt * 4) {
          const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 0.85;
          b.position.set(Math.cos(a) * r, water.position.y + 0.01, Math.sin(a) * r);
          b.userData.age = 0;
          b.userData.size = rand(0.5, 1.3);
          b.visible = true;
        } else continue;
      }
      b.userData.age += dt * 1.6;
      b.scale.setScalar(Math.max(0.001, Math.sin(Math.PI * Math.min(1, b.userData.age)) * b.userData.size));
      if (b.userData.age >= 1) b.visible = false;
    }
    if (Math.random() < dt * 2.2) d.k.puff(V(d.pot.position.x + rand(-0.5, 0.5), 0.75, d.pot.position.z + rand(-0.5, 0.5)), 0.4, 0.75);
  };
  d.k.tickers.add(d.boil);
}

// The top of whatever is in the bowl: broth, or the noodle pile if the broth is low.
const surface = (d) => Math.max(d.surface || LEVEL, 0.5);

// One pinch of garnish landing on the bowl.
function dropGarnish(d, kind, x, z, instant = false) {
  let m;
  if (kind === 'onion') {
    const kit = d.onionKit;
    m = new THREE.Mesh(kit.geo, kit.mats[d.rings.length % 3 === 0 ? 1 : 0]);
    m.castShadow = true;
    m.rotation.set(Math.PI / 2 + rand(-0.5, 0.5), rand(0, 3), rand(-0.4, 0.4));
  } else {
    m = GARNISH.find((g) => g.id === kind).make(Math.floor(rand(1, 999)));
    m.scale.setScalar(kind === 'sesame' ? 1.3 : 1.5);
    m.rotation.y = rand(0, 6);
  }
  const y = surface(d) + 0.04 + rand(0, 0.05) + Math.min(0.12, d.rings.length * 0.0015);
  d.k.stage.add(m);
  d.rings.push(m);
  if (instant) { m.position.set(x, y, z); return m; }
  m.position.set(x + rand(-0.1, 0.1), 1.3, z + rand(-0.1, 0.1));
  d.k.fly(m, V(x, y, z), 360, 0.1, ease.out);
  return m;
}

// Chopsticks on the right, a renge spoon on the left.
function utensils(d) {
  d.sticks = M.chopsticks();
  d.sticks.position.set(2.02, 0.02, 1.35);
  d.sticks.rotation.y = 1.3;
  d.spoon = RM.renge();
  d.spoon.position.set(-1.95, 0, 1.6);
  d.spoon.rotation.y = 0.45;
  d.k.stage.add(d.sticks, d.spoon);
}

// A spot inside the bowl, pulled in from the rim.
function inBowl(p, max = 0.92) {
  const dx = p.x - BOWL.x, dz = p.z - BOWL.z, r = Math.hypot(dx, dz);
  const s = r > max ? max / r : 1;
  return { x: BOWL.x + dx * s, z: BOWL.z + dz * s, r };
}

// Broth runs over the rim and across the table: the bowl cannot be saved.
async function overflow(d, ui, hint) {
  const { k } = d;
  const u = d.bowl.userData;
  u.setLevel(RIM - 0.005);
  d.puddle = RM.pool(u.broth.material.color.getHex(), 0.9);
  d.puddle.position.set(BOWL.x, 0.012, BOWL.z);
  d.puddle.scale.setScalar(1.2);
  k.stage.add(d.puddle);
  for (let i = 0; i < 6; i++) k.puff(V(BOWL.x, 0.9, BOWL.z), 1.6, 0.8);
  await k.tween(800, (e) => d.puddle.scale.setScalar(1.2 + 1.0 * e), ease.out);
  ui.ruin({ title: 'The bowl overflowed', hint, objects: [d.bowl, ...(d.bundles || []).filter((b) => b.parent === k.stage), d.puddle] });
}

export const ramen = {
  id: 'ramen',
  name: 'Japanese ramen',
  noun: 'Japanese ramen',
  blurb: 'Thin noodles in creamy pork broth, soft egg',
  color: '#2E5274',
  piece: 'bite',
  ready: 'Your ramen is ready',
  wrapHint: 'Wrapped in cloth, tied in a knot',
  openHint: 'Tap the cloth to untie it',

  setup(k) {
    const d = { k, toppings: [], rings: [], tare: [], onionKit: RM.onionKit(), topN: 0, noriN: 0 };
    d.pot = RM.pot();
    d.pot.position.copy(POT);
    k.stage.add(d.pot);
    d.bowl = RM.ramenBowl();
    d.bowl.position.copy(BOWL);
    k.stage.add(d.bowl);
    d.pool = RM.pool(PLAIN);
    d.pool.position.y = 0.125;
    d.pool.scale.setScalar(0.001);
    d.pool.visible = false;
    d.bowl.add(d.pool);
    buildNoodles(d);
    pose(d, 'block', 'block', 0);
    boil(d);
    return d;
  },

  steps: [
    {
      title: 'Season the bowl',
      hint: 'Pick a tare. Each tap adds a spoonful',
      start(d, ui) {
        this.over = false;
        this.flying = 0;
        this.a = ui.amount({ label: 'Tare', ideal: [0.35, 0.65] });
        ui.choices([...TARE.map((t) => ({ ...t, make: () => RM.tareDish(t.color) })), DONE], (id) => (id === 'done' ? this.finish(d, ui) : this.spoon(d, id, ui)));
      },
      // A renge carries a spoonful over from the side and tips it into the bowl.
      async spoon(d, id, ui) {
        if (this.over) return;
        const { k } = d;
        d.tare.push(id);
        const n = d.tare.length;
        this.a.set(n * 0.2);
        ui.progress(Math.min(1, n / 3));
        if (n === 1) ui.hint("Add more, or tap That's it");
        const s = RM.renge();
        const blob = RM.dollop(TARE.find((t) => t.id === id).color);
        blob.position.y = 0.12;
        s.add(blob);
        s.position.set(2.3, 0.4, 0.6);
        s.rotation.y = 0.6;
        k.stage.add(s);
        this.flying++;
        await k.fly(s, V(BOWL.x + 0.35 + rand(-0.1, 0.1), 1.05, BOWL.z - 0.1), 380, 0.5);
        await k.tween(200, (e) => { s.rotation.z = 1.3 * e; });
        k.stage.attach(blob);
        k.fly(blob, V(BOWL.x + rand(-0.12, 0.12), 0.14, BOWL.z + rand(-0.12, 0.12)), 260, 0, easeIn).then(() => {
          blob.visible = false;
          d.pool.visible = true;
          d.pool.material.color.copy(brothColor(d.tare.slice(0, Math.max(1, d.tare.length))));
          const r = Math.min(0.5, 0.2 + 0.06 * n);
          k.tween(220, (e) => d.pool.scale.setScalar(Math.max(0.001, d.pool.scale.x + (r - d.pool.scale.x) * e)));
          this.flying--;
        });
        k.tween(200, (e) => { s.rotation.z = 1.3 * (1 - e); });
        await k.fly(s, V(3.4, 0.3, 0.2), 360, 0.4);
        k.stage.remove(s);
      },
      finish(d, ui) {
        if (this.over) return;
        this.over = true;
        const w = this.a.verdict();
        if (!d.tare.length) ui.flaw('No tare: the broth is bland');
        else if (w === 'little') ui.flaw('Not enough tare: a bit bland');
        else if (w === 'much') ui.flaw('Too much tare: very salty');
        ui.choicesDone();
        ui.progress(1);
        ui.next();
      },
      async skip(d, ui) {
        if (this.over) return;
        const plan = ['tonkotsu', 'shoyu', 'tonkotsu'];
        for (let i = 0; this.a.verdict() === 'little' && i < 3; i++) { this.spoon(d, plan[d.tare.length % 3], ui); await wait(260); }
        while (this.flying > 0) await wait(80);
        this.finish(d, ui);
      }
    },
    {
      title: 'Pour the broth',
      hint: 'Hold to pour. Let go when it looks right',
      hintTilt: 'Tilt your phone to pour, or press and hold',
      async start(d, ui) {
        this.v = 0;
        this.lean = 0;
        this.held = false;
        this.auto = false;
        this.finished = false;
        this.idle = 0;
        this.told = false;
        this.a = ui.amount({ label: 'Broth', ideal: [0.7, 1.05] });
        const u = d.bowl.userData;
        const col = brothColor(d.tare);
        u.broth.material.color.copy(col);
        u.broth.visible = false;
        d.jug = RM.jug();
        d.jug.position.set(1.95, 0, BOWL.z - 0.6);
        d.jug.rotation.y = 0.25;
        d.jug.scale.setScalar(0.001);
        d.stream = RM.stream();
        d.stream.material.color.copy(col);
        d.k.stage.add(d.jug, d.stream);
        d.k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
        await pop(d.k, d.jug, 1.1);
      },
      pourTick(d, dt) {
        const j = d.jug, u = d.bowl.userData, ui = this.ui;
        // Holding pours fully; tilting the phone pours as far as it leans.
        const target = this.finished ? 0 : this.held ? 1 : Math.min(1, this.lean * 1.6);
        j.userData.tilt = (j.userData.tilt || 0) + (target - (j.userData.tilt || 0)) * Math.min(1, dt * 7);
        const t = j.userData.tilt;
        j.position.set(1.95 - 0.8 * t, 1.05 * t, BOWL.z - 0.6 + 0.1 * t);
        j.rotation.set(0, 0.25 * (1 - t), 1.75 * t);
        const pouring = !this.finished && t > 0.8;
        d.stream.visible = pouring;
        if (pouring) {
          this.idle = 0;
          this.told = false;
          this.v += dt * 0.42;
          this.a.set(this.v);
          ui.progress(Math.min(1, this.v / 0.9));
          const y = Math.min(RIM - 0.005, brothY(this.v));
          u.broth.visible = y > 0.17;
          u.setLevel(Math.max(0.17, y));
          d.pool.visible = y < 0.2;
          const tip = j.userData.tip.getWorldPosition(V(0, 0, 0));
          const h = Math.max(0.05, tip.y - y - BOWL.y);
          d.stream.position.set(tip.x, y + h / 2, tip.z);
          d.stream.scale.set(1, h, 1);
          if (Math.random() < dt * 8) d.k.puff(V(BOWL.x, y + 0.3, BOWL.z), 1.2, 0.8);
          if (brothY(this.v) >= SPILL) return this.spill(d);
          if (this.auto && this.v >= 0.88) this.finish(d);
        } else if (!this.finished && this.v > 0.15 && !this.held) {
          // Once the cook stops pouring for a moment, that is the amount.
          this.idle += dt;
          if (!this.told) { this.told = true; ui.hint('Hold to pour more'); }
          if (this.idle > 1.6) this.finish(d);
        }
      },
      async spill(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        d.stream.visible = false;
        d.k.tickers.delete(this.tick);
        d.k.fly(d.jug, V(4.6, 0, 0.8), 500, 0.2).then(() => { d.jug.visible = false; });
        await overflow(d, this.ui, 'Way too much broth. Throw it away and start again');
      },
      async finish(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        d.stream.visible = false;
        d.brothV = this.v;
        d.surface = brothY(this.v);
        const w = this.a.verdict();
        if (w === 'little') this.ui.flaw('Not much broth: the noodles sit dry');
        else if (w === 'much') this.ui.flaw('Too much broth: thin and watery');
        await wait(350);
        d.k.tickers.delete(this.tick);
        await d.k.fly(d.jug, V(4.6, 0, 0.8), 500, 0.2);
        d.jug.visible = false;
        this.ui.next();
      },
      down() { if (!this.finished) this.held = true; },
      up() { if (!this.auto) this.held = false; },
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      skip(d) {
        if (this.finished) return;
        if (this.v >= 0.88) return this.finish(d);
        this.auto = true;
        this.held = true;
      },
      end() { this.held = false; this.lean = 0; }
    },
    {
      title: 'Boil the noodles',
      hint: 'Drag or tap the noodles into the pot',
      async start(d) {
        this.drag = null;
        this.dropped = false;
        this.h = null;
        this.last = null;
        this.draining = false;
        this.autoStir = false;
        d.stir = 0;
        d.board = RM.board(1.3, 1.1);
        d.board.position.copy(BLOCK);
        d.board.scale.setScalar(0.001);
        d.noodles.position.set(BLOCK.x, 0.08, BLOCK.z);
        d.noodles.rotation.y = 0.2;
        d.noodles.scale.setScalar(0.001);
        d.k.stage.add(d.board, d.noodles);
        pop(d.k, d.board, 1, 380);
        await pop(d.k, d.noodles, 0.85, 420);
      },
      async drop(d, ui) {
        if (this.dropped) return;
        this.dropped = true;
        this.drag = null;
        const { k } = d;
        k.tween(600, (e) => { d.noodles.rotation.y = 0.2 * (1 - e); d.noodles.scale.setScalar(0.85 + 0.15 * e); });
        await k.fly(d.noodles, V(POT.x, IN_POT + 0.05, POT.z), 600, 0.9);
        for (let i = 0; i < 8; i++) k.puff(V(POT.x, 0.7, POT.z), 1.1, 0.9);
        await k.tween(260, (e) => { d.noodles.position.y = IN_POT + 0.05 - 0.05 * Math.sin(Math.PI * e); }, ease.out);
        k.fly(d.board, V(4.6, 0, BLOCK.z), 500, 0.2).then(() => { d.board.visible = false; });
        this.boilNow(d, ui);
      },
      // From here the noodles cook in real time. Stirring keeps them apart; draining is up to the cook.
      boilNow(d, ui) {
        ui.hint('Stir so they don\u2019t stick. Drain when they\u2019re done');
        d.sticks2 = RM.cookSticks();
        d.sticks2.scale.setScalar(0.001);
        d.k.stage.add(d.sticks2);
        this.placeSticks(d, -0.6);
        pop(d.k, d.sticks2, 1, 420);
        this.h = ui.heat({ food: 'ramen', kind: 'boil', ruin: 'mushy', cookS: 5, goodS: 3.5, overS: 2.5, objects: [d.noodles], action: 'Drain them', look: (t) => this.soggy(d, t) });
        // Done for the cook: they are stirred gently too, but the timing stays theirs.
        d.k.tickers.add(this.tick = (dt) => { if (this.autoStir && !this.draining) this.stirBy(d, dt * 2.5); this.apply(d); });
        this.h.done.then((how) => this.drain(d, ui, how));
      },
      placeSticks(d, a) {
        const r = 0.42;
        d.sticks2.position.set(POT.x + Math.cos(a) * r, 0.42, POT.z + Math.sin(a) * r);
        d.sticks2.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      },
      // Raw to cooked: the block loosens (more if stirred), goes pale gold, and the water clouds.
      apply(d) {
        const h = this.h;
        if (!h || this.draining) return;
        const c = Math.min(1, h.level);
        pose(d, 'block', 'loose', ease.inOut(Math.min(1, 0.3 * c + d.stir)));
        if (h.level < 1) d.noodleMat.color.copy(C_RAW).lerp(C_COOKED, c);
        if (h.level < 1) d.pot.userData.water.material.color.copy(C_WATER).lerp(C_CLOUDY, c);
        this.placeSticks(d, -0.6 - d.noodles.rotation.y);
      },
      // Overcooked: the strands go pale, swell up and the water turns starchy.
      soggy(d, t) {
        d.mush = t;
        d.swell = 1 + 0.65 * t;
        for (const s of d.strands) { s.material.color.copy(C_COOKED).lerp(C_MUSHY, t); s.material.roughness = 0.55 + 0.35 * t; }
        d.pot.userData.water.material.color.copy(C_CLOUDY).lerp(C_MURKY, t);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.5); return Math.atan2(p.z - POT.z, p.x - POT.x); },
      stirBy(d, da) {
        d.noodles.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2);
      },
      // The pot tips over the bowl and the noodles slide in. Broth that was already near the rim spills.
      async drain(d, ui, how) {
        if (this.draining) return;
        this.draining = true;
        const { k } = d;
        k.tickers.delete(this.tick);
        if (how === 'over') ui.flaw('Overcooked: soft, swollen noodles');
        d.clump = d.stir < 0.35;
        if (d.clump) ui.flaw('Not stirred: the noodles stuck in a clump');
        k.fly(d.sticks2, V(4.6, 0, -0.6), 400, 0.4).then(() => { d.sticks2.visible = false; });
        const p0 = d.pot.position.clone(), n0 = d.noodles.position.clone(), ny = d.noodles.rotation.y;
        k.tween(620, (e) => {
          d.pot.position.lerpVectors(p0, V(POT.x, 1.1, BOWL.z - 1.35), e);
          d.pot.rotation.x = 1.15 * e;
          d.noodles.position.lerpVectors(n0, V(POT.x, 1.2, BOWL.z - 0.9), e);
        });
        await wait(520);
        k.tickers.delete(d.boil);
        for (const b of d.pot.userData.bubbles) b.visible = false;
        k.tween(620, (e) => {
          if (d.clump) pose(d, 'block', 'nest', 0.55 * e);
          else pose(d, 'loose', 'nest', e);
          d.noodles.rotation.y = ny * (1 - e);
        });
        await k.fly(d.noodles, BOWL.clone(), 620, 0.3, ease.out);
        for (let i = 0; i < 10; i++) k.puff(V(BOWL.x, 0.9, BOWL.z), 1.4, 1);
        k.tween(220, (e) => d.pot.userData.water.scale.setScalar(Math.max(0.001, 1 - e)));
        // The bundles now live on the table so they can be picked and eaten one by one.
        for (const b of d.bundles) k.stage.attach(b);
        const pp = d.pot.position.clone();
        k.tween(600, (e) => { d.pot.rotation.x = 1.15 * (1 - e); });
        k.fly(d.pot, V(-4.8, 0, pp.z), 600, 0.4).then(() => { d.pot.visible = false; });
        // The noodles push the broth up.
        const y0 = d.surface || brothY(0.9), y1 = y0 + RISE;
        if (y1 >= SPILL) return overflow(d, ui, 'The noodles pushed it over the rim. Throw it away and start again');
        d.surface = y1;
        await k.tween(300, (e) => d.bowl.userData.setLevel(y0 + RISE * e));
        ui.next();
      },
      down(d, e) {
        if (!this.dropped) {
          const hit = d.k.pick(e, [d.noodles, d.board]);
          this.drag = { hit: !!hit, x: e.clientX, y: e.clientY, moved: false };
          return;
        }
        if (this.h && !this.draining) this.last = this.angleAt(d, e);
      },
      move(d, e) {
        const g = this.drag;
        if (g && !this.dropped) {
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
          if (!g.moved || !g.hit) return;
          const p = d.k.point(e, 0.4);
          d.noodles.position.set(p.x, 0.4, p.z);
          return;
        }
        if (this.last == null || !this.h || this.draining) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        this.stirBy(d, da);
      },
      up(d, e, ui) {
        this.last = null;
        const g = this.drag;
        this.drag = null;
        if (!g || this.dropped) return;
        // A tap anywhere drops it in; a drag drops it if it ends near the pot.
        if (!g.moved || !g.hit || flat(d.noodles.position, POT) < 1.9) this.drop(d, ui);
        else d.k.fly(d.noodles, V(BLOCK.x, 0.08, BLOCK.z), 350, 0.3);
      },
      // Two fingers turning on the screen stir the pot too.
      twist(d, a) { if (this.h && !this.draining) this.stirBy(d, a * 4); },
      // A quick flick down the screen tips the pot out (once they are cooked).
      flick(d, v) { if (this.h && !this.draining && v.vy > 0 && Math.abs(v.vy) > Math.abs(v.vx)) this.h.takeOff(); },
      // Only the drop (and a gentle stir) can be done for the cook: the timing is theirs.
      skip(d, ui) { if (!this.dropped) { this.autoStir = true; this.drop(d, ui); } },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Add the toppings',
      hint: 'Pick toppings. Tap again for more',
      start(d, ui) {
        this.over = false;
        this.flying = 0;
        ui.choices([...TOPS.map((t) => ({ id: t.id, name: t.name, swatch: t.swatch, make: (s) => make(t.id, s) })), DONE], (id) => (id === 'done' ? this.finish(d, ui) : this.place(d, id, ui)));
      },
      // The next free spot: round the bowl, then piled higher once the ring is full.
      slot(d, kind) {
        if (kind === 'nori') {
          const i = d.noriN++;
          const x = [-0.08, 0.34, -0.48, 0.66, -0.78][i % 5];
          return { pos: V(BOWL.x + x, 0.36 + Math.floor(i / 5) * 0.06, BOWL.z - 0.74 + Math.abs(x) * 0.25 + Math.floor(i / 5) * 0.1), rot: new THREE.Euler(-0.26, x * 0.3, 0) };
        }
        const i = d.topN++;
        const a = 0.5 + i * 2.39996, r = 0.44 + 0.13 * (i % 3);
        const t = TOPS.find((x) => x.id === kind).rot;
        return {
          pos: V(BOWL.x + Math.cos(a) * r, surface(d) + 0.06 + Math.floor(i / 8) * 0.07, BOWL.z + Math.sin(a) * r),
          rot: new THREE.Euler(t[0], -a, t[2])
        };
      },
      async place(d, kind, ui) {
        if (this.over) return;
        const { k } = d;
        const m = make(kind, d.toppings.length + 5);
        const { pos, rot } = this.slot(d, kind);
        m.userData = { kind, placed: true };
        m.add(RM.hitArea(0.3, 0.4, 0.1));
        m.position.set(2.2, 0.9, 0.3);
        m.scale.setScalar(0.001);
        k.stage.add(m);
        d.toppings.push(m);
        ui.progress(Math.min(1, d.toppings.length / 6));
        if (d.toppings.length === 1) ui.hint("More, or tap That's it");
        this.flying++;
        k.tween(480, (e) => {
          m.scale.setScalar(Math.max(0.001, e));
          m.rotation.set(rot.x * e, rot.y * e, rot.z * e);
        });
        await k.fly(m, pos, 480, 0.9);
        this.flying--;
      },
      finish(d, ui) {
        if (this.over) return;
        this.over = true;
        ui.choicesDone();
        ui.progress(1);
        ui.next();
      },
      async skip(d, ui) {
        if (this.over) return;
        if (!d.toppings.length) for (const t of CLASSIC) { this.place(d, t.kind, ui); await wait(120); }
        while (this.flying > 0) await wait(80);
        this.finish(d, ui);
      }
    },
    {
      title: 'Garnish',
      hint: 'Drag across the bowl to sprinkle',
      hintTilt: 'Shake your phone to sprinkle, or drag across the bowl',
      start(d, ui) {
        this.last = null;
        this.down_ = false;
        this.over = false;
        this.kind = 'onion';
        d.sprinkles = 0;
        this.a = ui.amount({ label: 'Garnish', ideal: [0.25, 0.8] });
        ui.choices([...GARNISH, { ...DONE }], (id) => {
          if (id === 'done') return this.finish(d, ui);
          this.kind = id;
          ui.hint(`Drag or shake to add ${GARNISH.find((g) => g.id === id).name.toLowerCase()}`);
        });
      },
      sprinkle(d, p, ui) {
        if (this.over) return;
        const b = inBowl(p);
        if (b.r > 1.25) return;
        dropGarnish(d, this.kind, b.x, b.z);
        d.sprinkles++;
        if (this.kind === 'onion' && Math.random() < 0.6) { const c = inBowl({ x: b.x + rand(-0.18, 0.18), z: b.z + rand(-0.18, 0.18) }); dropGarnish(d, 'onion', c.x, c.z); d.sprinkles++; }
        this.a.set(d.sprinkles / 40);
        ui.progress(Math.min(1, d.sprinkles / 24));
      },
      finish(d, ui) {
        if (this.over) return;
        this.over = true;
        this.down_ = false;
        if (this.a.verdict() === 'much') ui.flaw('Buried in garnish: you can\u2019t taste the broth');
        ui.choicesDone();
        // The last step: nothing comes after it to put the meter away.
        this.a.done();
        ui.next();
      },
      down(d, e, ui) {
        if (this.over) return;
        this.down_ = true;
        const p = d.k.point(e, 0.6);
        this.last = p;
        this.sprinkle(d, p, ui);
      },
      move(d, e, ui) {
        if (!this.down_ || this.over) return;
        const p = d.k.point(e, 0.6);
        if (this.last && flat(p, this.last) < 0.16) return;
        this.last = p;
        this.sprinkle(d, p, ui);
      },
      up() { this.down_ = false; this.last = null; },
      // Each shake scatters a pinch across the bowl.
      shake(d, strength, ui) {
        if (this.over) return;
        for (let i = 0; i < Math.round(2 + strength * 2); i++) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.95;
          this.sprinkle(d, V(BOWL.x + Math.cos(a) * r, 0, BOWL.z + Math.sin(a) * r), ui);
        }
      },
      async skip(d, ui) {
        this.down_ = false;
        this.kind = 'onion';
        for (let i = 0; !this.over && d.sprinkles < 22 && i < 40; i++) {
          const a = i * 0.9, r = 0.85 * Math.abs(Math.sin(i * 0.37));
          this.sprinkle(d, V(BOWL.x + Math.cos(a) * r, 0, BOWL.z + Math.sin(a) * r), ui);
          await wait(45);
        }
        await wait(300);
        this.finish(d, ui);
      },
      end() { this.down_ = false; }
    }
  ],

  // The table once cooking is done: steam off the bowl and chopsticks beside it.
  async serve(d) {
    for (const b of d.bundles) if (!b.userData.hit) { b.userData.hit = RM.hitArea(0.32, 0.4, 0.45); b.add(b.userData.hit); }
    utensils(d);
    d.sticks.scale.setScalar(0.001);
    d.spoon.scale.setScalar(0.001);
    pop(d.k, d.spoon, 1);
    await pop(d.k, d.sticks, 1);
    d.ticker = (dt) => { if (Math.random() < dt * 3) d.k.puff(V(BOWL.x, 0.75, BOWL.z), 1.4, 0.8); };
    d.k.tickers.add(d.ticker);
  },

  // Everything cooked and in the bowl at once, for someone opening a gift.
  setupServed(k) {
    const d = { k, toppings: [], rings: [], onionKit: RM.onionKit(), surface: LEVEL };
    d.bowl = RM.ramenBowl();
    d.bowl.position.copy(BOWL);
    d.bowl.userData.setLevel(LEVEL);
    d.bowl.userData.broth.visible = true;
    k.stage.add(d.bowl);
    buildNoodles(d);
    pose(d, 'nest', 'nest', 1);
    d.noodleMat.color.setHex(RM.R.cooked);
    d.noodles.position.copy(BOWL);
    k.stage.add(d.noodles);
    for (const b of d.bundles) { k.stage.attach(b); b.userData.hit = RM.hitArea(0.32, 0.4, 0.45); b.add(b.userData.hit); }
    for (const t of CLASSIC) {
      const m = make(t.kind);
      m.userData = { kind: t.kind, placed: true };
      m.position.set(BOWL.x + t.to[0], t.to[1], BOWL.z + t.to[2]);
      m.rotation.set(...t.rot);
      m.add(RM.hitArea(0.3, 0.4, 0.1));
      k.stage.add(m);
      d.toppings.push(m);
    }
    for (let i = 0; i < 30; i++) {
      const a = i * 2.4, r = 0.9 * Math.sqrt((i + 0.5) / 30);
      dropGarnish(d, 'onion', BOWL.x + Math.cos(a) * r, BOWL.z + Math.sin(a) * r, true).position.y = 0.6 + (i % 4) * 0.012;
    }
    utensils(d);
    return d;
  },

  // An indigo cloth drops over the bowl and is tied in a knot on top.
  async wrap(d, instant = false) {
    if (d.ticker) d.k.tickers.delete(d.ticker);
    d.cloth = d.cloth || RM.cloth();
    const { drape, knot } = d.cloth.userData;
    d.cloth.visible = true;
    d.cloth.position.copy(BOWL);
    d.k.stage.add(d.cloth);
    if (instant) { drape.scale.setScalar(1); drape.position.y = 0; knot.scale.setScalar(1); return; }
    knot.scale.setScalar(0.001);
    drape.scale.set(1, 0.05, 1);
    drape.position.y = 1.6;
    await d.k.tween(700, (e) => { drape.scale.set(1, Math.max(0.05, e), 1); drape.position.y = 1.6 * (1 - e); }, ease.out);
    await d.k.tween(520, (e) => { knot.scale.setScalar(Math.max(0.001, e)); knot.rotation.y = (1 - e) * 1.2; }, ease.back);
  },

  async unwrap(d) {
    const { drape, knot } = d.cloth.userData;
    await d.k.tween(380, (e) => { knot.scale.setScalar(Math.max(0.001, 1 - e)); knot.rotation.y = e * 1.5; });
    for (let i = 0; i < 12; i++) d.k.puff(V(BOWL.x, 0.9, BOWL.z), 1.8, 1.1);
    d.k.tween(700, (e) => drape.scale.set(1, Math.max(0.05, 1 - 0.8 * e), 1));
    await d.k.fly(d.cloth, V(3.8, 0.3, -1.4), 700, 1.6);
    d.cloth.visible = false;
    d.ticker = (dt) => { if (Math.random() < dt * 3) d.k.puff(V(BOWL.x, 0.75, BOWL.z), 1.4, 0.8); };
    d.k.tickers.add(d.ticker);
  },

  eatables(d) { return [...d.bundles, ...d.toppings].filter((x) => x.visible && !x.userData.eaten); },

  // Chopsticks lift a bundle of noodles or a topping, and it is gone in one bite.
  async bite(d, piece) {
    const { k } = d;
    piece.userData.eaten = true;
    const sticks = d.sticks;
    const home = sticks.position.clone(), r0 = sticks.rotation.y;
    const isNoodles = d.bundles.includes(piece);
    const spot = piece.position.clone();
    const at = isNoodles ? piece.position.clone().add(V(0, 0.55, 0)) : piece.position.clone();
    k.tween(300, (e) => { sticks.rotation.y = lerp(r0, 0, e); });
    await k.fly(sticks, V(at.x + 0.9, at.y + 0.3, at.z), 300, 0.4);
    const up = V(piece.position.x, piece.position.y + 0.8, piece.position.z);
    k.fly(sticks, V(up.x + 0.9, up.y + 0.4, up.z), 320, 0);
    if (isNoodles) { const s0 = piece.scale.clone(); k.tween(320, (e) => piece.scale.set(s0.x * (1 - 0.35 * e), s0.y * (1 + 0.6 * e), s0.z * (1 - 0.35 * e))); }
    await k.fly(piece, up, 320, 0);
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    k.fly(sticks, mouth.clone().add(V(0.9, 0.3, 0)), 420, 0.3);
    await k.fly(piece, mouth, 420, 0.3, easeIn);
    piece.visible = false;
    if (isNoodles) for (const r of d.rings) if (flat(r.position, spot) < 0.3 && Math.random() < 0.6) r.visible = false;
    k.tween(350, (e) => { sticks.rotation.y = lerp(0, r0, e); });
    await k.fly(sticks, home, 350, 0.3);
    sticks.rotation.y = r0;
  }
};
