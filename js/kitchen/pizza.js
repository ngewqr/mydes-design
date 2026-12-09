// Pizza: roll the dough, spread the sauce, sprinkle the cheese, add toppings, bake it in a little
// wood-fired oven and cut it into eight slices. The pie is eight wedges from the start (see
// pizza-models.js), so every topping already belongs to the slice it will be eaten with.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as Z from './pizza-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeIn = (t) => t * t * t;
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const P = V(0, 0, -0.2);            // middle of the board
const TOP = 0.1;                    // board surface
const O = V(0, 0, -1.45);           // oven
const PEEL_Z = 1.0;                 // where the peel waits in front of the oven
const PEEL_S = 0.53;                // the pie on the peel, small enough for the oven mouth
const TOPPINGS = 10;
const CUTS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
const NAMES = ['pepperoni', 'mushrooms', 'olives', 'basil'];
const BOWLS = [-1.65, -0.55, 0.55, 1.65].map((x) => V(x, 0, 2.05));
const SERVER = { pos: V(1.75, 0.02, 1.4), rot: 0.8 };
// Places for toppings when the step is done for you, in the middle of each slice.
const SPOTS = [
  ...Array.from({ length: 8 }, (_, i) => [(i + 0.5) * Z.W, 0.98]),
  ...Array.from({ length: 4 }, (_, i) => [(2 * i + 1.5) * Z.W, 0.5])
].map(([a, r]) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r }));

const RAW = new THREE.Color(Z.K.dough), BAKED = new THREE.Color(Z.K.crust);
const CHEESE = new THREE.Color(Z.K.cheese), MELTED = new THREE.Color(Z.K.melted);
const PEP = new THREE.Color(Z.K.pepperoni), PEP_B = new THREE.Color(Z.K.pepperoniBaked);
const BASIL = new THREE.Color(Z.K.basil), BASIL_B = new THREE.Color(Z.K.basilBaked);

// Crust browns, cheese melts and spreads, toppings darken. b runs from 0 (raw) to 1 (baked).
function applyBake(d, b) {
  const m = d.mats;
  d.bake = b;
  m.dough.color.copy(RAW).lerp(BAKED, b);
  m.shred.color.copy(CHEESE).lerp(MELTED, b);
  m.melt.opacity = Math.min(1, b * 1.15);
  m.pepperoni.color.copy(PEP).lerp(PEP_B, b);
  m.basil.color.copy(BASIL).lerp(BASIL_B, b);
  for (const s of d.slices) {
    s.userData.melt.visible = b > 0;
    for (const c of s.userData.shreds.children) {
      if (c.userData.falling) continue;
      c.scale.set(1 + 0.3 * b, 1 - 0.65 * b, 1 + 1.3 * b);
      c.position.y = c.userData.y - 0.01 * b;
    }
    for (const t of s.userData.tops.children) {
      if (t.userData.type === 'pepperoni') t.scale.set(1 - 0.08 * b, 1, 1 - 0.08 * b);
    }
  }
}

function setSauce(d, s) {
  for (const sl of d.slices) {
    sl.userData.sauce.visible = s > 0.002;
    sl.userData.sauce.scale.set(Math.max(0.001, s), 1, Math.max(0.001, s));
  }
}

// Adds one shred of cheese at a point on the pie (pie coordinates); it falls from the hand unless settled.
function addShred(d, x, z, R = Math.random, settled = false) {
  const p = Z.settle(x, z, 1.22, 0.07);
  const s = Z.shred(d.mats);
  const sl = d.slices[p.i];
  const y = 0.098 + R() * 0.022;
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

// Puts a cluster of one topping on the pie (pie coordinates), flying from `from` when given.
async function addTopping(d, type, x, z, from = null, R = Math.random) {
  const p = Z.settle(x, z, 1.04, 0.2);
  const t = Z.topping(type, d.mats, R);
  const tops = d.slices[p.i].userData.tops;
  d.topPos.push({ x: p.x, z: p.z });
  if (!from) { t.position.set(p.x, 0.12, p.z); tops.add(t); return t; }
  t.position.copy(from);
  t.scale.setScalar(0.6);
  d.k.stage.add(t);
  d.k.tween(420, (e) => t.scale.setScalar(0.6 + 0.4 * e), ease.back);
  await d.k.fly(t, V(P.x + p.x, TOP + 0.12, P.z + p.z), 420, 0.9);
  tops.attach(t);
  return t;
}

// Moves every slice away from a cut, so the pie opens up along it.
function pushFor(slices, c) {
  const n = V(-Math.sin(c), 0, Math.cos(c));
  for (const s of slices) s.userData.push.addScaledVector(n, Math.sign(s.userData.dir.dot(n)) * 0.042);
}

// The pie is split into 16 patches (8 slices, inner and outer ring) that each hold some cheese.
const cellOf = (x, z) => Z.sliceAt(x, z) + (Math.hypot(x, z) < 0.7 ? 0 : 8);
const CAP = Array.from({ length: 16 }, (_, c) => (c < 8 ? 9 : 19));
const CHEESE_DONE = Math.round(CAP.reduce((a, b) => a + b) * 0.9);
// Points (pie coordinates) for the cheese still missing from each patch; marks them as filled.
function cheeseGaps(d, R) {
  const out = [];
  d.cells.forEach((n, c) => {
    for (; n < CAP[c]; n++) {
      const a = (c % 8 + 0.12 + 0.76 * R()) * Z.W, r = c < 8 ? 0.12 + Math.sqrt(R()) * 0.55 : 0.72 + R() * 0.5;
      out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    }
    d.cells[c] = CAP[c];
  });
  return out;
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
    const d = { k, mats: Z.pieMats(), cells: new Array(16).fill(0), shredCount: 0, tops: 0, topPos: [], cuts: [], bake: 0 };
    d.board = Z.board();
    d.board.position.copy(P);
    d.pie = Z.pie(d.mats);
    d.pie.position.set(P.x, TOP, P.z);
    d.slices = d.pie.userData.slices;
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
      hint: 'Pinch out to stretch it, or drag up and down',
      start(d) {
        d.roll = 0;
        this.drag = false;
        this.dust = 0;
        d.pin = Z.rollingPin();
        this.pinZ = P.z + 1.5;
        d.pin.position.set(P.x, this.pinY(d, this.pinZ), this.pinZ);
        d.pin.scale.setScalar(0.001);
        d.k.stage.add(d.pin);
        pop(d.k, d.pin);
      },
      pinY(d, z) { return TOP + Z.doughHeight(Math.abs(z - P.z), Math.min(1, d.roll)) + 0.16; },
      movePin(d, z, ui, add = true) {
        z = clamp(z, P.z - 1.55, P.z + 1.6);
        const dz = z - this.pinZ;
        this.pinZ = z;
        d.pin.position.set(P.x, this.pinY(d, z), z);
        d.pin.rotation.x += dz / 0.16;
        if (add) d.roll += Math.abs(dz) / 8;
        this.dust += Math.abs(dz);
        if (this.dust > 0.5) { this.dust = 0; d.k.puff(V(P.x + (Math.random() - 0.5) * 1.6, TOP + 0.25, z), 0.4, 0.4); }
        const t = Math.min(1, d.roll);
        Z.setRoll(d.pie, ease.out(t));
        ui.progress(t);
        if (t >= 1 && !d.rolled) { d.rolled = true; this.finish(d, ui); }
      },
      async finish(d, ui) {
        this.drag = false;
        await d.k.fly(d.pin, V(3.4, 0.3, P.z + 1.4), 550, 0.5);
        d.pin.visible = false;
        ui.next();
      },
      // Two fingers spread apart stretch the dough; the pin rests while they do.
      pinch(d, ratio, ui) {
        if (d.rolled || ratio <= 1) return;
        d.roll += (ratio - 1) * 0.45;
        if (Math.random() < 0.15) d.k.puff(V(P.x + (Math.random() - 0.5) * 2, TOP + 0.25, P.z + (Math.random() - 0.5) * 2), 0.4, 0.4);
        this.movePin(d, this.pinZ, ui, false);
      },
      twoDown() { this.drag = false; },
      down(d, e, ui) { if (!d.rolled) { this.drag = true; this.movePin(d, d.k.point(e, 0.3).z, ui); } },
      move(d, e, ui) { if (this.drag && !d.rolled) this.movePin(d, d.k.point(e, 0.3).z, ui); },
      up() { this.drag = false; },
      async skip(d, ui) {
        if (d.rolled) return;
        this.drag = false;
        const from = d.roll, z0 = this.pinZ;
        await d.k.tween(1500, (e) => {
          if (d.rolled) return;
          d.roll = from + (1 - from) * e;
          this.movePin(d, z0 + (P.z - z0) * e + Math.sin(e * Math.PI * 4) * 1.2 * (1 - e * 0.5), ui, false);
        }, ease.linear);
      }
    },
    {
      title: 'Spread the sauce',
      hint: 'Drag in circles to spread it',
      async start(d) {
        d.sauceT = 0;
        this.last = null;
        d.ladle = Z.ladle();
        d.ladle.position.set(P.x + 0.2, TOP + 0.7, P.z + 0.2);
        d.ladle.scale.setScalar(0.001);
        d.k.stage.add(d.ladle);
        await pop(d.k, d.ladle);
        setSauce(d, 0.001);
        if (!d.sauceT) await d.k.tween(450, (e) => { if (!d.sauceT) setSauce(d, 0.18 * e); }, ease.out);
      },
      angle(d, e) { const p = d.k.point(e, TOP); return Math.atan2(p.z - P.z, p.x - P.x); },
      ladleTo(d, x, z) {
        let dx = x - P.x, dz = z - P.z;
        const r = Math.hypot(dx, dz);
        if (r > 1.25) { dx *= 1.25 / r; dz *= 1.25 / r; }
        d.ladle.position.set(P.x + dx, TOP + 0.3, P.z + dz);
      },
      apply(d, ui) {
        const t = Math.min(1, d.sauceT);
        setSauce(d, 0.18 + 0.82 * t);
        ui.progress(t);
        if (t >= 1 && !d.sauced) { d.sauced = true; this.finish(d, ui); }
      },
      async finish(d, ui) {
        this.last = null;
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
        d.mats.sauce.map.rotation -= da * 0.4;
        d.sauceT += Math.abs(da) / (Math.PI * 2 * 2.2);
        this.apply(d, ui);
      },
      up() { this.last = null; },
      async skip(d, ui) {
        if (d.sauced) return;
        this.last = null;
        const from = d.sauceT;
        await d.k.tween(1400, (e) => {
          if (d.sauced) return;
          const a = e * Math.PI * 5, r = 0.25 + 0.95 * e;
          this.ladleTo(d, P.x + Math.cos(a) * r, P.z + Math.sin(a) * r);
          d.sauceT = from + (1 - from) * e;
          this.apply(d, ui);
        }, ease.linear);
      }
    },
    {
      title: 'Add the cheese',
      hint: 'Drag across the pizza to sprinkle',
      hintTilt: 'Shake the phone to sprinkle, or drag',
      async start(d) {
        this.prev = null;
        this.acc = 0;
        d.cheese = Z.cheeseBowl(d.mats);
        d.cheese.position.set(-1.95, 0, 1.75);
        d.cheese.scale.setScalar(0.001);
        d.pinch = Z.pinch(d.mats);
        d.pinch.position.set(-1.95, 0.55, 1.75);
        d.pinch.visible = false;
        d.k.stage.add(d.cheese, d.pinch);
        await pop(d.k, d.cheese);
      },
      // Shreds only land where there is still room, so the whole pie has to be covered.
      drop(d, x, z, ui) {
        if (d.cheesed) return;
        for (let i = 0; i < 2; i++) {
          const p = Z.settle(x - P.x + (Math.random() - 0.5) * 0.4, z - P.z + (Math.random() - 0.5) * 0.4, 1.22, 0.07);
          const c = cellOf(p.x, p.z);
          if (d.cells[c] >= CAP[c]) continue;
          d.cells[c]++;
          d.shredCount++;
          addShred(d, p.x, p.z);
        }
        ui.progress(d.shredCount / CHEESE_DONE);
        if (d.shredCount >= CHEESE_DONE) { d.cheesed = true; this.finish(d, ui); }
      },
      async finish(d, ui) {
        this.prev = null;
        // The last few gaps fill themselves.
        for (const q of cheeseGaps(d, Math.random)) { addShred(d, q.x, q.z); await wait(12); }
        await wait(380);
        d.pinch.visible = false;
        await d.k.fly(d.cheese, V(-3.4, 0, 1.6), 500, 0.4);
        d.cheese.visible = false;
        ui.next();
      },
      down(d, e, ui) {
        if (d.cheesed) return;
        this.prev = d.k.point(e, TOP);
        this.acc = 0;
        d.pinch.visible = true;
        d.pinch.position.set(this.prev.x, 0.85, this.prev.z);
        this.drop(d, this.prev.x, this.prev.z, ui);
      },
      move(d, e, ui) {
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
          this.drop(d, prev.x + (p.x - prev.x) * f, prev.z + (p.z - prev.z) * f, ui);
        }
        if (this.prev) this.prev = p;
      },
      up(d) { this.prev = null; if (!d.cheesed) d.pinch.visible = false; },
      // A shake throws a handful over the patches that still need cheese.
      shake(d, strength, ui) {
        if (d.cheesed || !d.pinch) return;
        const n = Math.round(8 * strength);
        for (let i = 0; i < n && !d.cheesed; i++) {
          const open = d.cells.map((c, j) => (c < CAP[j] ? j : -1)).filter((j) => j >= 0);
          if (!open.length) break;
          const c = open[(Math.random() * open.length) | 0];
          const a = (c % 8 + 0.12 + 0.76 * Math.random()) * Z.W, r = c < 8 ? 0.12 + Math.sqrt(Math.random()) * 0.55 : 0.72 + Math.random() * 0.5;
          d.cells[c]++;
          d.shredCount++;
          addShred(d, Math.cos(a) * r, Math.sin(a) * r);
        }
        d.pinch.visible = true;
        d.pinch.position.set(P.x + (Math.random() - 0.5) * 1.4, 0.95, P.z + (Math.random() - 0.5) * 1.4);
        ui.progress(d.shredCount / CHEESE_DONE);
        if (d.shredCount >= CHEESE_DONE) { d.cheesed = true; this.finish(d, ui); }
      },
      async skip(d, ui) {
        if (d.cheesed) return;
        this.prev = null;
        // Sweep round the pie, dropping into every gap in turn.
        const gaps = cheeseGaps(d, Math.random).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
        let n = 0;
        d.pinch.visible = true;
        await d.k.tween(1400, (e) => {
          while (n < gaps.length * e && !d.cheesed) {
            const q = gaps[n++];
            d.pinch.position.set(P.x + q.x, 0.85, P.z + q.z);
            const c = cellOf(q.x, q.z);
            d.cells[c]++;
            d.shredCount++;
            addShred(d, q.x, q.z);
            ui.progress(d.shredCount / CHEESE_DONE);
          }
        }, ease.linear);
        if (!d.cheesed) { d.cheesed = true; this.finish(d, ui); }
      }
    },
    {
      title: 'Add toppings',
      hint: 'Tap the pizza to add pepperoni',
      async start(d) {
        this.sel = 0;
        d.bowls = Z.TYPES.map((type, i) => {
          const b = Z.ramekin(type, d.mats);
          b.position.copy(BOWLS[i]);
          b.scale.setScalar(0.001);
          b.userData.type = type;
          d.k.stage.add(b);
          return b;
        });
        for (const b of d.bowls) { pop(d.k, b); await wait(70); }
        await wait(300);
        this.select(d, 0, true);
      },
      select(d, i, quiet) {
        const old = d.bowls[this.sel];
        this.sel = i;
        if (old !== d.bowls[i]) d.k.tween(200, (e) => { old.position.y = 0.14 * (1 - e); old.scale.setScalar(1.12 - 0.12 * e); });
        const b = d.bowls[i];
        d.k.tween(320, (e) => { b.position.y = 0.14 * e; b.scale.setScalar(1 + 0.12 * e); }, ease.back);
        if (!quiet) this.ui.hint(`Tap the pizza to add ${NAMES[i]}`);
      },
      place(d, x, z, ui) {
        if (d.tops >= TOPPINGS) return;
        d.tops++;
        ui.progress(d.tops / TOPPINGS);
        const b = d.bowls[this.sel];
        const done = addTopping(d, Z.TYPES[this.sel], x - P.x, z - P.z, b.position.clone().add(V(0, 0.35, 0)));
        if (d.tops === 2) ui.hint('Tap a bowl to switch topping');
        if (d.tops >= TOPPINGS && !d.topped) {
          d.topped = true;
          done.then(() => wait(250)).then(() => ui.next());
        }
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
        while (d.tops < TOPPINGS) {
          const free = SPOTS.filter((s) => d.topPos.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 0.38));
          const s = free[0] || SPOTS[d.tops % SPOTS.length];
          if (d.tops % 2 === 0) this.select(d, (d.tops / 2 | 0) % 4, true);
          this.place(d, P.x + s.x, P.z + s.z, ui);
          await wait(160);
        }
      }
    },
    {
      title: 'Bake it',
      hint: 'Flick it up into the oven, or slide it',
      start(d) {
        this.phase = 'enter';
        this.held = false;
        this.drag = null;
        this.heat = 0;
        this.auto = false;
        this.entered = this.enter(d);
      },
      async enter(d) {
        const { k } = d;
        d.bowls.forEach((b, i) => k.fly(b, V(BOWLS[i].x * 1.2 + (i < 2 ? -3 : 3), 0, 2.2), 500, 0.3).then(() => { b.visible = false; }));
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
        this.ui.hint('Press and hold, or twist to turn it');
      },
      ovenTick(d, dt, now) {
        const u = d.oven.userData;
        const baking = this.phase === 'hold' && (this.held || this.auto || now - (this.turned || 0) < 300);
        this.heat += ((baking ? 1 : this.phase === 'hold' ? 0.35 : 0.15) - this.heat) * Math.min(1, dt * 4);
        const flick = 0.85 + 0.15 * Math.sin(now / 60) * Math.sin(now / 97);
        u.glow.emissiveIntensity = 0.1 + this.heat * 1.4 * flick;
        d.light.intensity = this.heat * 7 * flick;
        u.flames.scale.set(0.6 + this.heat * 0.5, Math.max(0.001, this.heat * 1.4 * flick), 0.6 + this.heat * 0.5);
        if (baking) {
          d.bakeT = Math.min(1, (d.bakeT || 0) + dt / 2.6);
          this.ui.progress(d.bakeT);
          applyBake(d, d.bakeT * 0.75);
          d.oven.scale.set(1 + Math.sin(now / 45) * 0.006, 1 + Math.sin(now / 60) * 0.008, 1);
          if (Math.random() < 0.35) d.k.puff(O.clone().add(u.chimney), 0.1, 0.55);
          if (d.bakeT >= 1) this.pullOut(d);
        }
      },
      async pullOut(d) {
        const { k } = d;
        this.phase = 'done';
        this.held = false;
        d.oven.scale.setScalar(1);
        await wait(200);
        await k.tween(550, (e) => this.peelAt(d, O.z + (PEEL_Z - O.z) * e), ease.inOut);
        for (let i = 0; i < 10; i++) k.puff(V(0, 0.4, PEEL_Z), 1.2, 1);
        // Back onto the board, still melting.
        d.board.visible = true;
        k.tween(500, (e) => d.board.scale.setScalar(Math.max(0.001, e)), ease.back);
        const r0 = Math.atan2(Math.sin(d.pie.rotation.y), Math.cos(d.pie.rotation.y));
        k.tween(600, (e) => { d.pie.scale.setScalar(PEEL_S + (1 - PEEL_S) * e); d.pie.rotation.y = r0 * (1 - e); });
        k.tween(1100, (e) => applyBake(d, 0.75 + 0.25 * e), ease.out);
        await k.fly(d.pie, V(P.x, TOP, P.z), 600, 0.6);
        for (let i = 0; i < 12; i++) k.puff(V(P.x, 0.5, P.z), 2, 1.1);
        k.tickers.delete(this.tick);
        k.tween(400, (e) => { d.light.intensity *= 1 - e; });
        k.fly(d.peel, V(0, 0, 4.4), 500, 0.2).then(() => { d.peel.visible = false; });
        await k.fly(d.oven, V(O.x, 0, -5.5), 600, 0.3);
        d.oven.visible = false;
        d.light.intensity = 0;
        this.ui.next();
      },
      down(d, e) {
        if (this.phase === 'slide') {
          this.drag = { z: d.k.point(e, 0.1).z, peel: d.peel.position.z, x: e.clientX, y: e.clientY, moved: false };
        } else if (this.phase === 'hold') this.held = true;
      },
      move(d, e) {
        if (this.phase !== 'slide' || !this.drag) return;
        if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 8) this.drag.moved = true;
        const z = d.k.point(e, 0.1).z;
        this.peelAt(d, clamp(this.drag.peel + (z - this.drag.z), O.z, PEEL_Z));
      },
      up(d) {
        this.held = false;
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
      // A quick swipe up the screen sends it in.
      flick(d, v) { if (this.phase === 'slide' && v.vy < -300 && -v.vy > Math.abs(v.vx)) this.slideIn(d); },
      // Two fingers turning in the oven: the pizza turns with them and bakes evenly.
      twist(d, da) {
        if (this.phase !== 'hold') return;
        d.pie.rotation.y -= da;
        this.turned = performance.now();
        d.bakeT = Math.min(1, (d.bakeT || 0) + Math.abs(da) * 0.06);
      },
      async skip(d) {
        await this.entered;
        if (this.phase === 'slide') await this.slideIn(d);
        if (this.phase === 'hold') this.held = true;
        this.auto = true;
      },
      end(d) { this.held = false; this.drag = null; if (this.tick) d.k.tickers.delete(this.tick); }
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
      async skip(d, ui) {
        this.cut = null;
        while (this.busy) await wait(60);
        while (d.cuts.length < 4) await this.doCut(d, CUTS.find((x) => !d.cuts.includes(x)), ui);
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
    d.rolled = d.sauced = d.cheesed = d.topped = d.sliced = true;
    setSauce(d, 1);
    for (const q of cheeseGaps(d, R)) addShred(d, q.x, q.z, R, true);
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
      s.quaternion.copy(q0).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, 0.3 * e));
      srv.position.copy(sv0).addScaledVector(v, 0.55 * e);
      srv.position.y = sv0.y + 0.65 * e - 0.02;
    }, ease.inOut);
    // A little wobble, then the strands snap.
    await k.tween(260, (e) => { s.position.y = 0.65 + Math.sin(e * Math.PI * 2) * 0.04; });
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
