// Pizza: roll the dough, spread a sauce, sprinkle cheese, add toppings, bake it in a little
// wood-fired oven and cut it into eight slices. The pie is eight wedges from the start (see
// pizza-models.js), so every topping already belongs to the slice it will be eaten with.
// Like a real pizza, the amounts are up to the cook: rolled too thin it tears, too much sauce
// goes soggy, piled too high the slices droop, and left in the oven too long it burns.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as Z from './pizza-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeIn = (t) => t * t * t;
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// False once the dish has been thrown away and started again.
const alive = (d) => !!d.pie.parent;

const P = V(0, 0, -0.2);            // middle of the board
const TOP = 0.1;                    // board surface
const O = V(0, 0, -1.45);           // oven
const PEEL_Z = 1.0;                 // where the peel waits in front of the oven
const PEEL_S = 0.53;                // the pie on the peel, small enough for the oven mouth
const CUTS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
const NAMES = { pepperoni: 'pepperoni', mushroom: 'mushrooms', olive: 'olives', basil: 'basil' };
const BOWLS = [-1.65, -0.55, 0.55, 1.65].map((x) => V(x, 0, 2.05));
const SERVER = { pos: V(1.75, 0.02, 1.4), rot: 0.8 };
// Places for toppings when the step is done for you, in the middle of each slice.
const SPOTS = [
  ...Array.from({ length: 8 }, (_, i) => [(i + 0.5) * Z.W, 0.98]),
  ...Array.from({ length: 4 }, (_, i) => [(2 * i + 1.5) * Z.W, 0.5])
].map(([a, r]) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r }));

// How much makes a good pizza. Amount meters run from 0, with 1.25 at the far end.
const ROLL_OK = 0.7;                // rolled to a proper base
const SAUCE_OK = 0.62;
const CHEESE_PER = 200;             // shreds for a meter reading of 1
const TOPS_PER = 16;                // topping clusters for a meter reading of 1
const DONE = { id: 'done', name: 'Done', swatch: '#7DA35C' };

const RAW = new THREE.Color(Z.K.dough), BAKED = new THREE.Color(Z.K.crust);
const CHEESES = {
  shred: [new THREE.Color(Z.K.cheese), new THREE.Color(Z.K.melted)],
  cheddar: [new THREE.Color(Z.K.cheddar), new THREE.Color(Z.K.cheddarMelted)],
  parmesan: [new THREE.Color(Z.K.parmesan), new THREE.Color(Z.K.parmesanMelted)]
};
const PEP = new THREE.Color(Z.K.pepperoni), PEP_B = new THREE.Color(Z.K.pepperoniBaked);
const BASIL = new THREE.Color(Z.K.basil), BASIL_B = new THREE.Color(Z.K.basilBaked);
const CHAR = new THREE.Color(0x2A170C);

// Crust browns, cheese melts and spreads, toppings darken. b runs from 0 (raw) to 1 (baked).
function applyBake(d, b) {
  const m = d.mats;
  d.bake = b;
  m.dough.color.copy(RAW).lerp(BAKED, b);
  for (const [k, [c0, c1]] of Object.entries(CHEESES)) m[k].color.copy(c0).lerp(c1, b);
  m.melt.opacity = Math.min(1, b * 1.15) * Math.min(1, d.shredCount / 90);
  m.pepperoni.color.copy(PEP).lerp(PEP_B, b);
  m.basil.color.copy(BASIL).lerp(BASIL_B, b);
  for (const s of d.slices) {
    s.userData.melt.visible = b > 0 && d.shredCount > 0;
    for (const c of s.userData.shreds.children) {
      if (c.userData.falling) continue;
      const k = c.userData.k || 1;
      c.scale.set(k * (1 + 0.3 * b), k * (1 - 0.65 * b), k * (1 + 1.3 * b));
      c.position.y = c.userData.y - 0.01 * b;
    }
    for (const t of s.userData.tops.children) {
      if (t.userData.type === 'pepperoni') t.scale.set(1 - 0.08 * b, 1, 1 - 0.08 * b);
    }
  }
}

// The rolled base: th is its thickness (1 is just right), w its width. Everything on top rides on it.
function setBase(d, th, w) {
  d.th = th;
  d.w = w;
  const off = 0.08 * (th - 1);
  for (const s of d.slices) {
    const u = s.userData;
    u.dough.scale.set(w, th, w);
    u.sauce.position.y = 0.086 + off;
    u.pool.position.y = 0.09 + off;
    u.melt.position.y = 0.112 + off;
    u.melt.scale.set(w, 1, w);
    u.shreds.position.y = u.tops.position.y = u.holes.position.y = off;
  }
}

// The sauce covers the base at about SAUCE_OK; past the ideal it floods to the rim and pools in the middle.
function setSauce(d, amt) {
  const cover = Math.min(1, 0.15 + amt / SAUCE_OK * 0.85), over = Math.max(0, amt - 0.8);
  const s = Math.max(0.001, (cover + Math.min(0.2, over * 0.45)) * d.w);
  const pool = Math.max(0.001, Math.min(1.35, 0.35 + over * 1.6) * d.w);
  for (const sl of d.slices) {
    const u = sl.userData;
    u.sauce.visible = amt > 0.002;
    u.sauce.scale.set(s, 1, s);
    u.pool.visible = over > 0;
    u.pool.scale.set(pool, 1, pool);
  }
}

function setSauceKind(d, kind) {
  d.sauceKind = kind;
  d.mats.sauce.map = Z.sauceTex(kind);
  d.mats.sauce.map.rotation = d.sauceSpin || 0;
  d.mats.sauce.needsUpdate = true;
  d.mats.pool.color.setHex(Z.SAUCES[kind].pool);
}

// The pie is split into 16 patches (8 slices, inner and outer ring), to spread cheese evenly.
const cellOf = (x, z, w = 1) => Z.sliceAt(x, z) + (Math.hypot(x, z) < 0.7 * w ? 0 : 8);
const CAP = Array.from({ length: 16 }, (_, c) => (c < 8 ? 9 : 19));
const CAP_SUM = CAP.reduce((a, b) => a + b);
const cellPoint = (c, R, w) => {
  const a = (c % 8 + 0.12 + 0.76 * R()) * Z.W, r = (c < 8 ? 0.12 + Math.sqrt(R()) * 0.55 : 0.72 + R() * 0.5) * w;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
};

// Adds one shred of cheese at a point on the pie (pie coordinates); it falls from the hand unless settled.
// Cheese piles up where there is already plenty.
function addShred(d, x, z, type = 'mozzarella', R = Math.random, settled = false) {
  const p = Z.settle(x, z, 1.22 * d.w, 0.07);
  const c = cellOf(p.x, p.z, d.w);
  d.cells[c]++;
  d.shredCount++;
  // Past a few hundred shreds the pile just gets deeper, without drawing every one.
  if (d.shredCount > 520) return null;
  const s = Z.shred(d.mats, type);
  s.userData.burn = 0.9;
  s.userData.k = type === 'parmesan' ? 0.7 : 1;
  const sl = d.slices[p.i];
  const y = 0.098 + R() * 0.022 + Math.min(0.16, Math.max(0, d.cells[c] - CAP[c] * 1.3) * 0.005);
  s.userData.y = y;
  s.rotation.set((R() - 0.5) * 0.3, R() * Math.PI, (R() - 0.5) * 0.3);
  sl.userData.shreds.add(s);
  if (settled) { s.position.set(p.x, y, p.z); return s; }
  s.userData.falling = true;
  s.position.set(p.x, 0.65 + R() * 0.15, p.z);
  const y0 = s.position.y, r0 = s.rotation.y;
  d.k.tween(300 + R() * 120, (e) => { s.position.y = y0 + (y - y0) * e; s.rotation.y = r0 + e * 2; }, easeIn).then(() => { s.userData.falling = false; s.position.y = y; });
  return s;
}

// Points (pie coordinates) to bring every patch up to a share of its cheese.
function cheeseGaps(d, R, share) {
  const out = [];
  d.cells.forEach((n, c) => { for (; n < Math.round(CAP[c] * share); n++) out.push({ c, ...cellPoint(c, R, d.w) }); });
  return out;
}

// Puts a cluster of one topping on the pie (pie coordinates), flying from `from` when given.
// Piled on, toppings stack on top of each other.
async function addTopping(d, type, x, z, from = null, R = Math.random) {
  const p = Z.settle(x, z, 1.04 * d.w, 0.2);
  const t = Z.topping(type, d.mats, R);
  t.traverse((o) => { o.userData.burn = 0.9; });
  const tops = d.slices[p.i].userData.tops;
  const under = d.topPos.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.26).length;
  const lift = Math.min(0.12, Math.max(0, d.shredCount - 260) * 0.0004);
  const y = 0.12 + lift + under * 0.04;
  d.topPos.push({ x: p.x, z: p.z });
  if (!from) { t.position.set(p.x, y, p.z); tops.add(t); return t; }
  t.position.copy(from);
  t.scale.setScalar(0.6);
  d.k.stage.add(t);
  d.k.tween(420, (e) => t.scale.setScalar(0.6 + 0.4 * e), ease.back);
  await d.k.fly(t, V(P.x + p.x, TOP + y + tops.position.y, P.z + p.z), 420, 0.9);
  if (!alive(d)) return t;
  tops.attach(t);
  return t;
}

// Moves every slice away from a cut, so the pie opens up along it.
function pushFor(slices, c) {
  const n = V(-Math.sin(c), 0, Math.cos(c));
  for (const s of slices) s.userData.push.addScaledVector(n, Math.sign(s.userData.dir.dot(n)) * 0.042);
}

export const pizza = {
  id: 'pizza',
  name: 'Pizza',
  blurb: 'Roll it, top it, bake it, slice it',
  color: '#B8401F',
  piece: 'slice',
  ready: 'Pizza is ready',
  wrapHint: 'Into the box, tied with string',
  openHint: 'Tap the box to open it',

  setup(k) {
    const d = { k, mats: Z.pieMats(), cells: new Array(16).fill(0), shredCount: 0, tops: 0, topPos: [], cuts: [], bake: 0, th: 1, w: 1, holes: [], sauceT: 0, sauceKind: 'tomato' };
    d.board = Z.board();
    d.board.position.copy(P);
    d.pie = Z.pie(d.mats);
    d.pie.position.set(P.x, TOP, P.z);
    d.slices = d.pie.userData.slices;
    // How fast each part chars in the oven.
    for (const s of d.slices) {
      const u = s.userData;
      u.dough.userData.burn = 1;
      u.melt.userData.burn = 0.95;
      u.sauce.userData.burn = u.pool.userData.burn = 0.85;
    }
    Z.setRoll(d.pie, 0);
    d.mats.sauce.map.rotation = 0;
    // The oven light lives here from the start, so lighting does not change mid-step.
    d.light = new THREE.PointLight(0xFF8A3D, 0, 5, 1.6);
    d.light.position.set(O.x, 0.8, O.z + 1.9);
    k.stage.add(d.board, d.pie, d.light);
    return d;
  },

  steps: [
    {
      title: 'Roll the dough',
      hint: 'Drag the pin up and down, or pinch out. Tap Done when it looks right',
      start(d, ui) {
        d.roll = 0;
        d.rolled = false;
        this.drag = false;
        this.dust = 0;
        this.warned = false;
        d.pin = Z.rollingPin();
        this.pinZ = P.z + 1.5;
        d.pin.position.set(P.x, this.pinY(d, this.pinZ), this.pinZ);
        d.pin.scale.setScalar(0.001);
        d.k.stage.add(d.pin);
        pop(d.k, d.pin);
        this.amt = ui.amount({ label: 'Rolled', ideal: [0.55, 0.9] });
        ui.choices([DONE], () => this.finish(d, ui));
      },
      pinY(d, z) { return TOP + Z.doughHeight(Math.abs(z - P.z), Math.min(1, d.roll / ROLL_OK)) * d.th + 0.16; },
      // Rolling past a proper base keeps thinning and widening it, until it starts to tear.
      shape(d, ui) {
        const t = Math.min(1, d.roll / ROLL_OK);
        Z.setRoll(d.pie, ease.out(t));
        const x = Math.max(0, d.roll - ROLL_OK);
        setBase(d, Math.max(0.3, 1 - x * 1.5), Math.min(1.16, 1 + x * 0.4));
        const tears = d.roll > 1.02 ? Math.min(7, 1 + Math.floor((d.roll - 1.02) / 0.05)) : 0;
        while (d.holes.length < tears) this.tear(d);
        this.amt.set(d.roll);
        if (d.roll > 0.9 && !this.warned) { this.warned = true; ui.hint('Getting very thin…'); }
      },
      tear(d) {
        const i = (d.holes.length * 3) % 8, a = (i + 0.3 + Math.random() * 0.4) * Z.W, r = (0.45 + Math.random() * 0.7) * d.w;
        const h = Z.hole(d.mats, 0.05 + Math.random() * 0.05);
        h.position.set(Math.cos(a) * r, 0.083, Math.sin(a) * r);
        h.rotation.y = Math.random() * 3;
        h.userData.burn = 0;
        d.slices[i].userData.holes.add(h);
        d.holes.push(h);
        pop(d.k, h, h.scale.x, 300);
      },
      movePin(d, z, ui, add = true) {
        z = clamp(z, P.z - 1.55, P.z + 1.6);
        const dz = z - this.pinZ;
        this.pinZ = z;
        d.pin.position.set(P.x, this.pinY(d, z), z);
        d.pin.rotation.x += dz / 0.16;
        if (add) d.roll += Math.abs(dz) / 11;
        this.dust += Math.abs(dz);
        if (this.dust > 0.5) { this.dust = 0; d.k.puff(V(P.x + (Math.random() - 0.5) * 1.6, TOP + 0.25, z), 0.4, 0.4); }
        this.shape(d, ui);
      },
      async finish(d, ui) {
        if (d.rolled) return;
        if (d.roll < 0.2) { ui.hint('Roll it out a bit first'); return; }
        d.rolled = true;
        this.drag = false;
        ui.choicesDone();
        const how = this.amt.verdict();
        this.amt.done();
        if (how === 'little') {
          // Rolled too little: it settles as a small, thick base.
          d.base = 'thick';
          const r0 = Math.min(1, d.roll / ROLL_OK), th = 1 + (ROLL_OK - d.roll) * 1.8;
          d.k.tween(450, (e) => { Z.setRoll(d.pie, ease.out(r0 + (1 - r0) * e)); setBase(d, 1 + (th - 1) * e, 1 + (1 / Math.sqrt(th) - 1) * e); });
          ui.flaw('Thick base: a bit doughy');
        } else if (how === 'much') {
          d.base = 'thin';
          d.torn = d.holes.length >= 2;
          if (!d.torn) ui.flaw('Very thin base: crisp but fragile');
        } else d.base = 'right';
        await d.k.fly(d.pin, V(3.4, 0.3, P.z + 1.4), 550, 0.5);
        d.pin.visible = false;
        ui.next();
      },
      // Two fingers spread apart stretch the dough; the pin rests while they do.
      pinch(d, ratio, ui) {
        if (d.rolled || ratio <= 1) return;
        d.roll += (ratio - 1) * 0.3;
        if (Math.random() < 0.15) d.k.puff(V(P.x + (Math.random() - 0.5) * 2, TOP + 0.25, P.z + (Math.random() - 0.5) * 2), 0.4, 0.4);
        this.movePin(d, this.pinZ, ui, false);
      },
      twoDown() { this.drag = false; },
      down(d, e, ui) { if (!d.rolled) { this.drag = true; this.movePin(d, d.k.point(e, 0.3).z, ui, false); } },
      move(d, e, ui) { if (this.drag && !d.rolled) this.movePin(d, d.k.point(e, 0.3).z, ui); },
      up() { this.drag = false; },
      async skip(d, ui) {
        if (d.rolled) return;
        this.drag = false;
        const from = d.roll, to = Math.max(from, ROLL_OK + 0.02), z0 = this.pinZ;
        await d.k.tween(1300, (e) => {
          if (d.rolled) return;
          d.roll = from + (to - from) * e;
          this.movePin(d, z0 + (P.z - z0) * e + Math.sin(e * Math.PI * 4) * 1.2 * (1 - e * 0.5), ui, false);
        }, ease.linear);
        this.finish(d, ui);
      }
    },
    {
      title: 'Spread the sauce',
      hint: 'Pick a sauce, then drag in circles to spread it. Tap Done when it looks right',
      async start(d, ui) {
        d.sauceT = 0;
        d.sauced = false;
        this.last = null;
        d.ladle = Z.ladle();
        d.ladle.position.set(P.x + 0.2, TOP + 0.7, P.z + 0.2);
        d.ladle.scale.setScalar(0.001);
        d.k.stage.add(d.ladle);
        this.amt = ui.amount({ label: 'Sauce', ideal: [0.45, 0.8] });
        ui.choices([
          ...Object.entries(Z.SAUCES).map(([id, s]) => ({ id: `pz-${id}`, name: s.name, swatch: s.base })),
          DONE
        ], (id) => (id === 'done' ? this.finish(d, ui) : this.dollop(d, id.slice(3), ui)));
        await pop(d.k, d.ladle);
      },
      angle(d, e) { const p = d.k.point(e, TOP); return Math.atan2(p.z - P.z, p.x - P.x); },
      ladleTo(d, x, z) {
        let dx = x - P.x, dz = z - P.z;
        const r = Math.hypot(dx, dz), m = 1.25 * d.w;
        if (r > m) { dx *= m / r; dz *= m / r; }
        d.ladle.position.set(P.x + dx, TOP + 0.3, P.z + dz);
      },
      // A tap on a sauce drops another ladleful of it in the middle.
      dollop(d, kind, ui) {
        if (d.sauced) return;
        if (kind !== d.sauceKind) setSauceKind(d, kind);
        d.sauceT += 0.15;
        const l = d.ladle;
        l.position.set(P.x, TOP + 0.3, P.z);
        d.k.tween(300, (e) => { l.position.y = TOP + 0.3 + Math.sin(Math.PI * e) * 0.35; });
        this.apply(d, ui);
      },
      apply(d, ui) {
        setSauce(d, d.sauceT);
        this.amt.set(d.sauceT);
      },
      async finish(d, ui) {
        if (d.sauced) return;
        d.sauced = true;
        this.last = null;
        ui.choicesDone();
        const how = this.amt.verdict();
        this.amt.done();
        if (how === 'much') { d.soggy = true; ui.flaw('Too much sauce: soggy middle'); }
        else if (how === 'little') ui.flaw(d.sauceT < 0.05 ? 'No sauce: a bit dry' : 'Hardly any sauce: a bit dry');
        await d.k.fly(d.ladle, V(3.3, 0.4, P.z + 1.3), 500, 0.5);
        d.ladle.visible = false;
        ui.next();
      },
      down(d, e) {
        if (d.sauced) return;
        this.last = this.angle(d, e);
        const p = d.k.point(e, TOP);
        this.ladleTo(d, p.x, p.z);
      },
      move(d, e, ui) {
        if (this.last == null || d.sauced) return;
        const a = this.angle(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        const p = d.k.point(e, TOP);
        this.ladleTo(d, p.x, p.z);
        d.sauceSpin = (d.sauceSpin || 0) - da * 0.4;
        d.mats.sauce.map.rotation = d.sauceSpin;
        d.sauceT += Math.abs(da) / (Math.PI * 2 * 3);
        this.apply(d, ui);
      },
      up() { this.last = null; },
      async skip(d, ui) {
        if (d.sauced) return;
        this.last = null;
        const from = d.sauceT, to = Math.max(from, SAUCE_OK);
        await d.k.tween(1300, (e) => {
          if (d.sauced) return;
          const a = e * Math.PI * 5, r = (0.25 + 0.95 * e) * d.w;
          this.ladleTo(d, P.x + Math.cos(a) * r, P.z + Math.sin(a) * r);
          d.sauceT = from + (to - from) * e;
          this.apply(d, ui);
        }, ease.linear);
        this.finish(d, ui);
      }
    },
    {
      title: 'Add the cheese',
      hint: 'Pick a cheese, then drag across the pizza to sprinkle. Tap Done when it looks right',
      hintTilt: 'Pick a cheese, then shake the phone or drag to sprinkle. Tap Done when it looks right',
      async start(d, ui) {
        this.prev = null;
        this.acc = 0;
        d.cheesed = false;
        d.cheeseType = 'mozzarella';
        d.cheese = Z.cheeseBowl(d.mats);
        d.cheese.position.set(-1.95, 0, 1.75);
        d.cheese.scale.setScalar(0.001);
        d.pinch = Z.pinch(d.mats);
        d.pinch.position.set(-1.95, 0.55, 1.75);
        d.pinch.visible = false;
        d.k.stage.add(d.cheese, d.pinch);
        this.amt = ui.amount({ label: 'Cheese', ideal: [0.45, 0.85] });
        const pile = (type) => (seed) => {
          const g = new THREE.Group(), R = Z.rng(seed);
          for (let i = 0; i < 14; i++) {
            const s = Z.shred(d.mats, type);
            s.position.set((R() - 0.5) * 0.3, R() * 0.06, (R() - 0.5) * 0.3);
            s.rotation.y = R() * 3;
            g.add(s);
          }
          return g;
        };
        ui.choices([
          { id: 'pz-mozzarella', name: 'Mozzarella', swatch: '#F3D274', make: pile('mozzarella') },
          { id: 'pz-cheddar', name: 'Cheddar', swatch: '#F0A23A', make: pile('cheddar') },
          { id: 'pz-parmesan', name: 'Parmesan', swatch: '#F7EFD6', make: pile('parmesan') },
          DONE
        ], (id) => {
          if (id === 'done') return this.finish(d, ui);
          d.cheeseType = id.slice(3);
          this.handful(d, 14, ui);
        });
        await pop(d.k, d.cheese);
      },
      show(d) { this.amt.set(d.shredCount / CHEESE_PER); },
      drop(d, x, z) {
        if (d.cheesed) return;
        for (let i = 0; i < 2; i++) addShred(d, x - P.x + (Math.random() - 0.5) * 0.4, z - P.z + (Math.random() - 0.5) * 0.4, d.cheeseType);
        this.show(d);
      },
      // A handful lands all over, a little more where there is less.
      handful(d, n, ui) {
        if (d.cheesed) return;
        for (let i = 0; i < n; i++) {
          let c = (Math.random() * 16) | 0;
          const c2 = (Math.random() * 16) | 0;
          if (d.cells[c2] / CAP[c2] < d.cells[c] / CAP[c]) c = c2;
          const q = cellPoint(c, Math.random, d.w);
          addShred(d, q.x, q.z, d.cheeseType);
        }
        d.pinch.visible = true;
        d.pinch.position.set(P.x + (Math.random() - 0.5) * 1.4, 0.95, P.z + (Math.random() - 0.5) * 1.4);
        this.show(d);
      },
      async finish(d, ui) {
        if (d.cheesed) return;
        d.cheesed = true;
        this.prev = null;
        ui.choicesDone();
        const how = this.amt.verdict();
        this.amt.done();
        if (how === 'much') { d.greasy = true; ui.flaw('Heaps of cheese: very greasy'); }
        else if (how === 'little') ui.flaw(d.shredCount ? 'Not much cheese' : 'No cheese at all');
        await wait(380);
        if (!alive(d)) return;
        d.pinch.visible = false;
        await d.k.fly(d.cheese, V(-3.4, 0, 1.6), 500, 0.4);
        d.cheese.visible = false;
        ui.next();
      },
      down(d, e) {
        if (d.cheesed) return;
        this.prev = d.k.point(e, TOP);
        this.acc = 0;
        d.pinch.visible = true;
        d.pinch.position.set(this.prev.x, 0.85, this.prev.z);
        this.drop(d, this.prev.x, this.prev.z);
      },
      move(d, e) {
        const prev = this.prev;
        if (!prev || d.cheesed) return;
        const p = d.k.point(e, TOP);
        const dist = flat(p, prev);
        d.pinch.position.set(p.x, 0.85, p.z);
        d.pinch.rotation.y += dist * 2;
        this.acc += dist;
        while (this.acc >= 0.05 && !d.cheesed) {
          this.acc -= 0.05;
          const f = 1 - this.acc / Math.max(dist, 1e-6);
          this.drop(d, prev.x + (p.x - prev.x) * f, prev.z + (p.z - prev.z) * f);
        }
        if (this.prev) this.prev = p;
      },
      up(d) { this.prev = null; if (!d.cheesed) d.pinch.visible = false; },
      shake(d, strength, ui) { if (d.pinch) this.handful(d, Math.round(8 * strength), ui); },
      async skip(d, ui) {
        if (d.cheesed) return;
        this.prev = null;
        // Sweep round the pie, dropping into every gap in turn.
        const want = 0.65 * CHEESE_PER / CAP_SUM;
        const gaps = cheeseGaps(d, Math.random, want).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        let n = 0;
        d.pinch.visible = true;
        await d.k.tween(1300, (e) => {
          while (n < gaps.length * e && !d.cheesed) {
            const q = gaps[n++];
            d.pinch.position.set(P.x + q.x, 0.85, P.z + q.z);
            addShred(d, q.x, q.z, d.cheeseType);
            this.show(d);
          }
        }, ease.linear);
        this.finish(d, ui);
      }
    },
    {
      title: 'Add toppings',
      hint: 'Pick a topping, then tap the pizza to add more. Tap Done when it looks right',
      async start(d, ui) {
        this.sel = 0;
        this.warned = false;
        d.topped = false;
        this.amt = ui.amount({ label: 'Toppings', ideal: [0.3, 0.9] });
        this.amt.set(0);
        d.bowls = Z.TYPES.map((type, i) => {
          const b = Z.ramekin(type, d.mats);
          b.position.copy(BOWLS[i]);
          b.scale.setScalar(0.001);
          b.userData.type = type;
          d.k.stage.add(b);
          return b;
        });
        ui.choices([
          ...Z.TYPES.map((type) => ({ id: `pz-${type}`, name: NAMES[type][0].toUpperCase() + NAMES[type].slice(1), swatch: '#' + Z.K[type].toString(16).padStart(6, '0'), make: (seed) => Z.topping(type, Z.pieMats(), Z.rng(seed)) })),
          DONE
        ], (id) => {
          if (id === 'done') return this.finish(d, ui);
          this.select(d, Z.TYPES.indexOf(id.slice(3)), true);
          this.place(d, null, null, ui);
        });
        for (const b of d.bowls) { pop(d.k, b); await wait(70); }
        await wait(300);
        if (alive(d) && !d.topped) this.select(d, this.sel, true);
      },
      select(d, i, quiet) {
        const old = d.bowls[this.sel];
        this.sel = i;
        if (old !== d.bowls[i]) d.k.tween(200, (e) => { old.position.y = 0.14 * (1 - e); old.scale.setScalar(1.12 - 0.12 * e); });
        const b = d.bowls[i];
        d.k.tween(320, (e) => { b.position.y = 0.14 * e; b.scale.setScalar(1 + 0.12 * e); }, ease.back);
        if (!quiet) this.ui.hint(`Tap the pizza to add ${NAMES[Z.TYPES[i]]}`);
      },
      // With no spot given, it goes in the emptiest place.
      place(d, x, z, ui) {
        if (d.topped) return;
        if (x == null) {
          const free = SPOTS.map((s) => ({ x: s.x * d.w, z: s.z * d.w })).filter((s) => d.topPos.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 0.38));
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * d.w;
          const s = free.length ? free[(Math.random() * free.length) | 0] : { x: Math.cos(a) * r, z: Math.sin(a) * r };
          x = P.x + s.x; z = P.z + s.z;
        }
        d.tops++;
        this.amt.set(d.tops / TOPS_PER);
        if (this.amt.verdict() === 'much' && !this.warned) { this.warned = true; ui.hint('That is a lot of topping…'); }
        const b = d.bowls[this.sel];
        addTopping(d, Z.TYPES[this.sel], x - P.x, z - P.z, b.position.clone().add(V(0, 0.35, 0)));
      },
      async finish(d, ui) {
        if (d.topped) return;
        d.topped = true;
        ui.choicesDone();
        const how = this.amt.verdict();
        this.amt.done();
        if (how === 'much') { d.droop = true; ui.flaw('Piled too high: the slices droop'); }
        await wait(500);
        if (alive(d)) ui.next();
      },
      down(d, e, ui) {
        if (d.topped || !d.bowls) return;
        const p = d.k.point(e, 0.1);
        let best = -1, bd = 0.6;
        d.bowls.forEach((b, i) => { const dist = flat(p, b.position); if (dist < bd) { bd = dist; best = i; } });
        if (best >= 0) { this.select(d, best); return; }
        if (flat(p, P) < 2.0) this.place(d, p.x, p.z, ui);
      },
      async skip(d, ui) {
        while (d.tops < 10 && !d.topped) {
          const free = SPOTS.filter((s) => d.topPos.every((q) => Math.hypot(q.x - s.x * d.w, q.z - s.z * d.w) > 0.38));
          const s = free[0] || SPOTS[d.tops % SPOTS.length];
          if (d.tops % 2 === 0) this.select(d, (d.tops / 2 | 0) % 4, true);
          this.place(d, P.x + s.x * d.w, P.z + s.z * d.w, ui);
          await wait(160);
          if (!alive(d)) return;
        }
        this.finish(d, ui);
      }
    },
    {
      title: 'Bake it',
      hint: 'Flick it up into the oven, or slide it',
      start(d, ui) {
        this.phase = 'enter';
        this.drag = null;
        this.heat = 0;
        this.h = null;
        this.entered = this.enter(d, ui);
      },
      async enter(d, ui) {
        const { k } = d;
        d.bowls.forEach((b, i) => k.fly(b, V(BOWLS[i].x * 1.2 + (i < 2 ? -3 : 3), 0, 2.2), 500, 0.3).then(() => { b.visible = false; }));
        // Dough rolled too thin tears as it is lifted.
        if (d.torn) {
          this.phase = 'torn';
          await wait(400);
          if (!alive(d)) return;
          const s0 = d.holes.map((h) => h.scale.x);
          for (const h of d.holes) h.position.y = 0.16;
          k.tween(600, (e) => d.holes.forEach((h, i) => h.scale.setScalar(s0[i] * (1 + 3.5 * e))), ease.out);
          await k.tween(600, (e) => { d.pie.rotation.z = Math.sin(e * Math.PI * 4) * 0.03 * (1 - e); });
          for (let i = 0; i < 6; i++) k.puff(V(P.x, 0.4, P.z), 1.4, 0.5);
          ui.ruin({ title: 'The base tore', hint: 'It was rolled too thin. Throw it away and start again', objects: [d.pie] });
          return;
        }
        d.oven = Z.oven();
        d.oven.position.copy(O);
        d.oven.scale.setScalar(0.001);
        d.peel = Z.peel();
        d.peel.position.set(0, 0, PEEL_Z);
        d.peel.scale.setScalar(0.001);
        k.stage.add(d.oven, d.peel);
        pop(k, d.oven, 1, 500);
        await pop(k, d.peel, 1, 420);
        // Onto the peel: the board steps aside while the pie hops across.
        k.tween(500, (e) => d.board.scale.setScalar(Math.max(0.001, 1 - e)));
        k.tween(550, (e) => d.pie.scale.setScalar(1 - (1 - PEEL_S) * e));
        await k.fly(d.pie, V(0, 0.045, PEEL_Z), 550, 0.6);
        d.board.visible = false;
        if (this.phase === 'enter') this.phase = 'slide';
        k.tickers.add(this.tick = (dt, now) => this.ovenTick(d, dt, now));
      },
      peelAt(d, z) {
        const lift = 0.29 * clamp((O.z + 2.45 - z) / 0.3, 0, 1);
        d.peel.position.set(0, lift, z);
        d.pie.position.set(0, lift + 0.045, z);
      },
      async slideIn(d) {
        this.seq = (this.seq || 0) + 1;
        this.phase = 'moving';
        this.drag = null;
        const z0 = d.peel.position.z;
        await d.k.tween(600, (e) => this.peelAt(d, z0 + (O.z - z0) * e), ease.inOut);
        this.phase = 'hold';
        this.bake(d, this.ui);
      },
      // In the oven it bakes on its own: thin bases are done (and burnt) fast, thick ones take longer.
      bake(d, ui) {
        const T = d.base === 'thin' ? { cookS: 3.5, goodS: 2.4, overS: 1.8 } : d.base === 'thick' ? { cookS: 7, goodS: 4, overS: 3 } : { cookS: 5, goodS: 3.5, overS: 2.5 };
        if (d.greasy || d.droop) T.cookS += 1;
        const h = this.h = ui.heat({ food: 'pizza', kind: 'burn', ruin: 'burnt', ...T, objects: [d.pie], action: 'Take it out', look: (t) => this.char(h, t) });
        ui.hint('Watch it bake. Twist to turn it');
        h.done.then((how) => this.pullOut(d, ui, how));
      },
      // Past baked, the crust chars first, then the cheese and toppings.
      char(h, t) {
        for (const x of h.mats || []) {
          const s = x.m.userData.burn ?? 0.7;
          // Colours mix in linear light, so push a little harder to read as charred.
          x.m.material.color.copy(x.color).lerp(CHAR, Math.min(1, t * s * 1.1));
          x.m.material.roughness = x.rough + (0.95 - x.rough) * t * s;
        }
      },
      ovenTick(d, dt, now) {
        const u = d.oven.userData, h = this.h;
        // Burnt: it comes out smoking, so the cook can see it.
        if (h && h.state === 'ruined' && this.phase === 'hold') {
          this.phase = 'burnt';
          d.k.tween(700, (e) => this.peelAt(d, O.z + (PEEL_Z - O.z) * e), ease.inOut);
        }
        const baking = this.phase === 'hold' && h && h.state !== 'off';
        this.heat += ((baking ? 1 : 0.15) - this.heat) * Math.min(1, dt * 4);
        const flick = 0.85 + 0.15 * Math.sin(now / 60) * Math.sin(now / 97);
        u.glow.emissiveIntensity = 0.1 + this.heat * 1.4 * flick;
        d.light.intensity = this.heat * 7 * flick;
        u.flames.scale.set(0.6 + this.heat * 0.5, Math.max(0.001, this.heat * 1.4 * flick), 0.6 + this.heat * 0.5);
        if (baking) {
          if (h.level < 1) applyBake(d, h.level);
          d.oven.scale.set(1 + Math.sin(now / 45) * 0.006, 1 + Math.sin(now / 60) * 0.008, 1);
          if (Math.random() < 0.35) d.k.puff(O.clone().add(u.chimney), 0.1, 0.55);
        }
      },
      async pullOut(d, ui, how) {
        const { k } = d;
        this.phase = 'done';
        if (how === 'over') ui.flaw('Crust a bit burnt');
        d.oven.scale.setScalar(1);
        await k.tween(550, (e) => this.peelAt(d, O.z + (PEEL_Z - O.z) * e), ease.inOut);
        for (let i = 0; i < 10; i++) k.puff(V(0, 0.4, PEEL_Z), 1.2, 1);
        // Back onto the board.
        d.board.visible = true;
        k.tween(500, (e) => d.board.scale.setScalar(Math.max(0.001, e)), ease.back);
        const r0 = Math.atan2(Math.sin(d.pie.rotation.y), Math.cos(d.pie.rotation.y));
        k.tween(600, (e) => { d.pie.scale.setScalar(PEEL_S + (1 - PEEL_S) * e); d.pie.rotation.y = r0 * (1 - e); });
        await k.fly(d.pie, V(P.x, TOP, P.z), 600, 0.6);
        for (let i = 0; i < 12; i++) k.puff(V(P.x, 0.5, P.z), 2, 1.1);
        k.tickers.delete(this.tick);
        k.tween(400, (e) => { d.light.intensity *= 1 - e; });
        k.fly(d.peel, V(0, 0, 4.4), 500, 0.2).then(() => { d.peel.visible = false; });
        await k.fly(d.oven, V(O.x, 0, -5.5), 600, 0.3);
        d.oven.visible = false;
        d.light.intensity = 0;
        ui.next();
      },
      down(d, e) {
        if (this.phase === 'slide') {
          this.drag = { z: d.k.point(e, 0.1).z, peel: d.peel.position.z, x: e.clientX, y: e.clientY, moved: false };
        }
      },
      move(d, e) {
        if (this.phase !== 'slide' || !this.drag) return;
        if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 8) this.drag.moved = true;
        const z = d.k.point(e, 0.1).z;
        this.peelAt(d, clamp(this.drag.peel + (z - this.drag.z), O.z, PEEL_Z));
      },
      up(d) {
        if (this.phase !== 'slide' || !this.drag) return;
        const g = this.drag;
        this.drag = null;
        if (!g.moved || d.peel.position.z < PEEL_Z - 0.55) this.slideIn(d);
        else {
          const z0 = d.peel.position.z;
          const id = this.seq = (this.seq || 0) + 1;
          d.k.tween(300, (e) => { if (this.seq === id) this.peelAt(d, z0 + (PEEL_Z - z0) * e); }, ease.out);
        }
      },
      // A quick swipe up the screen sends it in; a swipe down pulls it out.
      flick(d, v) {
        if (this.phase === 'slide' && v.vy < -300 && -v.vy > Math.abs(v.vx)) this.slideIn(d);
        else if (this.phase === 'hold' && this.h && v.vy > 300 && v.vy > Math.abs(v.vx)) this.h.takeOff();
      },
      // Two fingers turning in the oven: the pizza turns with them.
      twist(d, da) { if (this.phase === 'hold') d.pie.rotation.y -= da; },
      // Only gets it into the oven: the baking is up to the cook.
      async skip(d) {
        await this.entered;
        if (this.phase === 'slide') await this.slideIn(d);
      },
      end(d) { this.drag = null; if (this.tick) d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Slice it',
      hint: 'Swipe across the pizza to cut it',
      async start(d) {
        this.cut = null;
        this.busy = false;
        d.cutter = Z.cutter();
        d.cutter.position.set(1.85, 0, 1.55);
        d.cutter.rotation.y = -0.6;
        d.cutter.scale.setScalar(0.001);
        d.k.stage.add(d.cutter);
        await pop(d.k, d.cutter);
      },
      at(d, e) { return d.k.point(e, TOP + 0.09); },
      down(d, e) {
        if (this.busy || d.cuts.length >= 4) return;
        const p = this.at(d, e);
        this.cut = { p0: p, last: p };
        d.cutter.position.set(p.x, TOP + 0.09, p.z);
      },
      move(d, e) {
        if (!this.cut) return;
        const p = this.at(d, e);
        const dx = p.x - this.cut.last.x, dz = p.z - this.cut.last.z, l = Math.hypot(dx, dz);
        if (l > 0.02) {
          d.cutter.rotation.y = Math.atan2(dx, dz) + Math.PI;
          d.cutter.userData.wheel.rotation.x -= l / 0.24;
          this.cut.last = p;
        }
        d.cutter.position.set(p.x, TOP + 0.09, p.z);
      },
      up(d, e, ui) {
        const c = this.cut;
        this.cut = null;
        if (!c || this.busy) return;
        const dx = c.last.x - c.p0.x, dz = c.last.z - c.p0.z;
        if (Math.hypot(dx, dz) < 0.7) return;
        let a = Math.atan2(dz, dx);
        a = ((a % Math.PI) + Math.PI) % Math.PI;
        const dist = (x) => { const v = Math.abs(x - a) % Math.PI; return Math.min(v, Math.PI - v); };
        const free = CUTS.filter((x) => !d.cuts.includes(x)).sort((p, q) => dist(p) - dist(q));
        if (free.length) this.doCut(d, free[0], ui);
      },
      async doCut(d, c, ui) {
        this.busy = true;
        d.cuts.push(c);
        const { k } = d;
        const dir = V(Math.cos(c), 0, Math.sin(c));
        const from = P.clone().addScaledVector(dir, -1.75), to = P.clone().addScaledVector(dir, 1.75);
        // The wheel runs the full width along the cut.
        const cutter = d.cutter;
        cutter.rotation.y = Math.atan2(dir.x, dir.z) + Math.PI;
        await k.fly(cutter, V(from.x, TOP + 0.09, from.z), 180, 0.15);
        await k.tween(320, (e) => {
          cutter.position.set(from.x + (to.x - from.x) * e, TOP + 0.09 + Math.sin(Math.PI * e) * 0.02, from.z + (to.z - from.z) * e);
          cutter.userData.wheel.rotation.x -= 0.35;
        }, ease.inOut);
        // Soaked with sauce and loaded with toppings, the middle gives way at the first cut.
        if (d.soggy && d.droop) return this.collapse(d, ui);
        pushFor(d.slices, c);
        const starts = d.slices.map((s) => s.position.clone());
        ui.progress(d.cuts.length / 4);
        await k.tween(300, (e) => d.slices.forEach((s, i) => s.position.lerpVectors(starts[i], s.userData.push, e)), ease.back);
        this.busy = false;
        if (d.cuts.length >= 4 && !d.sliced) {
          d.sliced = true;
          await k.fly(cutter, V(3.4, 0, 1.6), 500, 0.5);
          cutter.visible = false;
          ui.next();
        }
      },
      async collapse(d, ui) {
        const { k } = d;
        k.fly(d.cutter, V(3.4, 0, 1.6), 400, 0.5);
        // Every slice sags into the middle, and the toppings slide in after it.
        await k.tween(700, (e) => {
          for (const s of d.slices) {
            const v = s.userData.dir;
            s.position.set(-v.x * 0.12 * e, -0.05 * e, -v.z * 0.12 * e);
            s.rotation.set(-v.z * 0.22 * e, 0, v.x * 0.22 * e);
          }
        }, ease.out);
        for (let i = 0; i < 6; i++) k.puff(V(P.x, 0.3, P.z), 0.8, 0.5);
        ui.ruin({ title: 'The middle fell apart', hint: 'Too much sauce and topping made it soggy. Throw it away and start again', objects: [d.pie] });
      },
      async skip(d, ui) {
        this.cut = null;
        while (this.busy) await wait(60);
        while (d.cuts.length < 4 && alive(d) && !(d.soggy && d.droop && d.cuts.length)) await this.doCut(d, CUTS.find((x) => !d.cuts.includes(x)), ui);
      }
    }
  ],

  // The cut pizza on its board, a server beside it, steam rising.
  async serve(d) {
    d.server = Z.server();
    d.server.position.copy(SERVER.pos);
    d.server.rotation.y = SERVER.rot;
    d.server.scale.setScalar(0.001);
    d.k.stage.add(d.server);
    await pop(d.k, d.server);
    this.steam(d);
  },

  steam(d) {
    d.ticker = (dt) => { if (Math.random() < dt * 3) d.k.puff(V(P.x, 0.4, P.z), 1.8, 0.8); };
    d.k.tickers.add(d.ticker);
  },

  // Everything baked, cut and on the table at once, for someone opening a gift.
  setupServed(k) {
    const d = this.setup(k);
    const R = Z.rng(2027);
    Z.setRoll(d.pie, 1);
    setBase(d, 1, 1);
    d.rolled = d.sauced = d.cheesed = d.topped = d.sliced = true;
    setSauce(d, SAUCE_OK);
    for (const q of cheeseGaps(d, R, 0.65 * CHEESE_PER / CAP_SUM)) addShred(d, q.x, q.z, 'mozzarella', R, true);
    SPOTS.forEach((s, i) => addTopping(d, Z.TYPES[[0, 1, 0, 2, 0, 3, 1, 2, 3, 0, 2, 3][i]], s.x, s.z, null, R));
    applyBake(d, 1);
    for (const c of CUTS) pushFor(d.slices, c);
    d.slices.forEach((s) => s.position.copy(s.userData.push));
    d.cuts = [...CUTS];
    d.server = Z.server();
    d.server.position.copy(SERVER.pos);
    d.server.rotation.y = SERVER.rot;
    k.stage.add(d.server);
    return d;
  },

  // Into a box, lid shut, red string tied round it.
  async wrap(d, instant = false) {
    const { k } = d;
    if (d.ticker) k.tickers.delete(d.ticker);
    if (!d.box) {
      d.box = Z.pizzaBox();
      d.box.position.copy(P);
      d.string = Z.boxString();
      d.string.position.copy(P);
      k.stage.add(d.box, d.string);
    }
    const { walls, lid } = d.box.userData;
    d.box.visible = d.string.visible = true;
    if (instant) {
      d.server.visible = false;
      walls.scale.y = 1;
      lid.rotation.x = 0;
      d.string.scale.setScalar(1);
      return;
    }
    k.fly(d.server, V(3.6, 0, 1.6), 450, 0.4).then(() => { d.server.visible = false; });
    walls.scale.y = 0.001;
    lid.rotation.x = -1.85;
    lid.scale.setScalar(0.001);
    d.string.scale.setScalar(0.001);
    d.box.scale.setScalar(1);
    await k.tween(450, (e) => { walls.scale.y = Math.max(0.001, e); lid.scale.setScalar(Math.max(0.001, e)); }, ease.back);
    await k.tween(650, (e) => { lid.rotation.x = -1.85 * (1 - e); }, ease.back);
    for (let i = 0; i < 6; i++) k.puff(V(P.x + (Math.random() - 0.5) * 3.6, 0.3, P.z + 2), 0.3, 0.6);
    await k.tween(500, (e) => d.string.scale.set(Math.max(0.001, e), 1, Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    const { k } = d;
    const { walls, lid } = d.box.userData;
    await k.tween(380, (e) => d.string.scale.setScalar(Math.max(0.001, 1 - e)));
    d.string.visible = false;
    await k.tween(600, (e) => { lid.rotation.x = -1.9 * e; }, ease.out);
    for (let i = 0; i < 14; i++) k.puff(V(P.x, 0.5, P.z), 2, 1.2);
    k.tween(450, (e) => lid.scale.setScalar(Math.max(0.001, 1 - e)));
    await k.tween(450, (e) => { walls.scale.y = Math.max(0.001, 1 - e); });
    d.box.visible = false;
    lid.scale.setScalar(1);
    d.server.visible = true;
    d.server.position.copy(SERVER.pos);
    await pop(k, d.server);
    this.steam(d);
  },

  eatables(d) { return d.slices.filter((s) => s.visible && !s.userData.eaten); },

  // The server slides under the slice and lifts it; the cheese stretches, then lets go.
  async bite(d, s) {
    const { k } = d;
    s.userData.eaten = true;
    const v = s.userData.dir.clone();
    const srv = d.server;
    const home = srv.position.clone(), r0 = srv.rotation.y;
    const under = (r) => V(P.x + s.position.x + v.x * r, TOP + 0.005, P.z + s.position.z + v.z * r);
    srv.rotation.y = Math.atan2(v.x, v.z);
    await k.fly(srv, under(2.3), 320, 0.4);
    await k.fly(srv, under(0.9), 260, 0, ease.out);

    // Cheese strands from the slice's cut edges back to the rest of the pie.
    const perp = V(-v.z, 0, v.x);
    const cheese = new THREE.MeshStandardMaterial({ color: Z.K.melted, roughness: 0.4 });
    const strands = [[0.35, -0.12], [0.6, 0.16], [0.5, 0]].map(([r, o]) => {
      const local = v.clone().multiplyScalar(r).addScaledVector(perp, o * r);
      local.y = 0.11;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6), cheese);
      m.visible = false;
      k.stage.add(m);
      return { m, local, anchor: s.localToWorld(local.clone()) };
    });
    const up = V(0, 1, 0), tmp = V(0, 0, 0);
    const pull = () => {
      s.updateMatrixWorld();
      for (const st of strands) {
        const tip = s.localToWorld(st.local.clone());
        tmp.subVectors(tip, st.anchor);
        const len = tmp.length();
        st.m.visible = len > 0.02;
        if (!st.m.visible) continue;
        st.m.position.copy(st.anchor).addScaledVector(tmp, 0.5);
        st.m.quaternion.setFromUnitVectors(up, tmp.normalize());
        const w = Math.max(0.25, 1 - len * 0.7) * (st.thin ?? 1);
        st.m.scale.set(w, len, w);
      }
    };
    k.tickers.add(pull);

    const s0 = s.position.clone(), q0 = s.quaternion.clone();
    const axis = V(-v.z, 0, v.x);
    const sv0 = srv.position.clone();
    await k.tween(650, (e) => {
      s.position.copy(s0).addScaledVector(v, 0.55 * e);
      s.position.y = 0.65 * e;
      // A slice piled too high flops down at the tip.
      s.quaternion.copy(q0).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (d.droop ? -0.45 : 0.3) * e));
      srv.position.copy(sv0).addScaledVector(v, 0.55 * e);
      srv.position.y = sv0.y + 0.65 * e - 0.02;
    }, ease.inOut);
    // A little wobble, then the strands snap.
    await k.tween(d.droop ? 420 : 260, (e) => { s.position.y = 0.65 + Math.sin(e * Math.PI * (d.droop ? 3 : 2)) * (d.droop ? 0.07 : 0.04); });
    await k.tween(200, (e) => { for (const st of strands) st.thin = 1 - e; });
    k.tickers.delete(pull);
    for (const st of strands) { k.stage.remove(st.m); st.m.geometry.dispose(); }

    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    const local = mouth.clone().sub(d.pie.position);
    k.fly(srv, mouth.clone().add(V(0, -0.3, 0.4)), 420, 0.3, easeIn);
    await k.fly(s, local, 420, 0.3, easeIn);
    s.visible = false;
    srv.rotation.y = r0;
    await k.fly(srv, home, 380, 0.3);
  }
};
