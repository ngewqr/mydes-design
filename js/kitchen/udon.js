// Udon and tempura, cooked like the real thing: add as much water to the dough as you like (too
// dry cracks, too wet goes sticky), boil the noodles in real time, pick what to fry and how thick
// the batter is, fry until golden (or burnt), pour the dashi (careful, it can overflow) and shake
// on the shichimi. Each step has the words shown on screen, pointer handlers and, except while
// something is on the heat, a skip.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as N from './udon-models.js';

const { U } = N;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const shrink = (k, obj, ms = 300) => { const s = obj.scale.x; return k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * (1 - e)))).then(() => { obj.visible = false; }); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeIn = (t) => t * t * t;

// Turns an object to a new rotation over time.
function turn(k, obj, to, ms = 450) {
  const from = obj.rotation.clone();
  return k.tween(ms, (e) => obj.rotation.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, from.z + (to.z - from.z) * e));
}

// The nearest of `list` to point p on the table, within max.
function nearest(list, p, max = 1.1, at = (o) => o.position) {
  let best = null, bd = max;
  for (const o of list) { const dist = flat(p, at(o)); if (dist < bd) { bd = dist; best = o; } }
  return best;
}

// The sheet of dough: six strips side by side, cut from the right.
const SW = 0.5, SL = 2.2, SHEET = V(0, 0, -0.5), TOP = SHEET.z - SL / 2;
const stripX = (i) => SHEET.x + (i - 2.5) * SW;
const POT = V(0, 0, -1.0), BATTER = V(0, 0, -0.1), FRYER = V(0, 0, -0.7), BOWL = V(0, 0, -0.55);
const IS = 1.15, BACK_Z = -1.95, TRAY = V(0, 0, 1.8);
const KINDS = ['prawn', 'potato', 'shiso', 'prawn'];
const LIFT = { prawn: 0.15, potato: 0.1, shiso: 0.05 };
// Tempura leaning on the back of the bowl: [angle round the bowl, distance out, height, tilt].
const LEAN = [[-2.3, 0.72, 0.78, 0.38], [-1.72, 0.88, 0.84, 0.95], [-1.22, 0.84, 0.81, 0.75], [-0.72, 0.72, 0.78, 0.38]];
const BROTH = 0.66;
const SPILL = 0.86;                       // dashi this high runs over the rim
const dashiY = (v) => 0.22 + 0.44 * v;    // dashi surface for an amount poured
const PITCHER = V(2.0, 0, -0.35);
const CUP = V(1.95, 0, -1.55);            // the water jug for the dough
const ONION = V(-1.85, 0, 0.85), BOARD = V(1.85, 0, 0.85), GOURD = V(1.95, 0, -1.45);
const DONE = { id: 'done', name: "That's it", swatch: '#3E7B4F' };
const FRY = [
  { id: 'prawn', name: 'Prawn', swatch: '#E9B2A2' },
  { id: 'potato', name: 'Sweet potato', swatch: '#F4C24C' },
  { id: 'shiso', name: 'Shiso leaf', swatch: '#4C8E3A' }
];

const C_FLOUR = new THREE.Color(0xF5EFE2), C_DOUGH = new THREE.Color(U.dough), C_WET = new THREE.Color(0xD5BC8A);
const C_COOKED = new THREE.Color(U.cooked), C_MUSHY = new THREE.Color(0xDCD6C8);

const make = (kind) => (kind === 'prawn' ? N.prawn() : kind === 'potato' ? N.sweetPotato() : N.shiso());

// Where the n pieces of tempura sit: in a row at the back, on the tray, in the oil, in the bowl.
const rowX = (i, n, w = 4.2) => (i - (n - 1) / 2) * Math.min(1.1, w / Math.max(1, n));
const itemScale = (n) => Math.min(IS, (IS * 5) / Math.max(5, n));
const traySpot = (it, n) => V(rowX(it.userData.i, n, 4.0), LIFT[it.userData.kind] + 0.04, TRAY.z);
function frySlot(i, n) {
  if (n === 1) return [0, 0, 0];
  const a = (i / n) * Math.PI * 2 + 0.4, r = n <= 6 ? 0.55 : (i % 2 ? 0.3 : 0.75);
  return [Math.cos(a) * r, Math.sin(a) * r, -a];
}

function leanPose(i, n = 4) {
  let phi, rc, yc, p;
  if (n === 4) [phi, rc, yc, p] = LEAN[i];
  else {
    const back = n > 6 && i % 2;
    phi = n === 1 ? -1.5 : -2.35 + 1.7 * (i / (n - 1));
    rc = back ? 0.6 : 0.8;
    yc = back ? 0.86 : 0.8;
    p = 0.6;
  }
  return { pos: V(BOWL.x + Math.cos(phi) * rc, yc, BOWL.z + Math.sin(phi) * rc), rot: new THREE.Euler(0, -phi, p) };
}

// Spring onions, kamaboko and shichimi as they sit in the finished bowl (children of the bowl).
function toppings(d, show) {
  d.onions = N.onions(22, 0.2);
  d.onions.position.set(-0.52, BROTH + 0.005, 0.32);
  d.kama = N.kamaboko();
  d.kama.position.set(BOWL.x + 0.5, BROTH - 0.035, BOWL.z + 0.36);
  d.kama.rotation.y = -0.45;
  d.specks = N.specks(44, 0.42);
  d.specks.position.set(0.08, BROTH + 0.006, 0.22);
  d.bowl.add(d.onions, d.specks);
  d.k.stage.add(d.kama);
  d.onions.visible = d.specks.visible = d.kama.visible = show;
}

const bowlTick = (d) => (dt) => { if (Math.random() < dt * 2) d.k.puff(V(BOWL.x + (Math.random() - 0.5), 1.25, BOWL.z - 0.2), 0.8, 0.6); };

// A jug tips over a spot and pours: shared by the water for the dough and the dashi for the bowl.
function pourJug(jug, stream, home, over, t, lift = 1.25) {
  jug.position.set(home.x + (over.x - home.x) * t, lift * t, home.z + (over.z - home.z) * t);
  jug.rotation.z = 1.25 * t;
  return jug.userData.tip.getWorldPosition(V(0, 0, 0));
}

export const udon = {
  id: 'udon',
  name: 'Udon and tempura',
  blurb: 'Wide flat noodles in dashi, with crisp tempura',
  color: '#2B5C8A',
  piece: 'bite',
  ready: 'Udon is ready',
  wrapHint: 'Lid on, wrapped in a cloth',
  openHint: 'Tap the cloth to untie it',

  setup(k) {
    const d = { k, strips: [], heap: [], items: [], dough: 'right', sag: 0 };
    d.noodleMat = N.noodleMat(U.dough, 0.85);
    d.noodleMat.color.copy(C_FLOUR);
    for (let i = 0; i < 6; i++) {
      const s = N.ribbon(d.noodleMat, SW, SL);
      s.position.set(stripX(i), 0.02, SHEET.z);
      k.stage.add(s);
      d.strips.push(s);
    }
    return d;
  },

  steps: [
    {
      title: 'Make the dough',
      hint: 'Hold to add water. Let go when it looks right',
      async start(d, ui) {
        d.cuts = 0;
        this.t = 0;
        this.roll = 0;
        this.phase = 'water';
        this.busy = false;
        this.drag = null;
        this.held = false;
        this.auto = false;
        this.water = 0;
        this.idle = 0;
        this.lean = 0;
        this.cracks = 0;
        this.a = ui.amount({ label: 'Water', ideal: [0.4, 0.62] });
        this.applyRoll(d);
        d.cup = N.pitcher();
        d.cup.position.copy(CUP);
        d.cup.scale.setScalar(0.001);
        d.cupStream = N.stream();
        d.cupStream.material.color.setHex(U.water);
        d.k.stage.add(d.cup, d.cupStream);
        d.k.tickers.add(this.tick = (dt) => this.waterTick(d, dt));
        await pop(d.k, d.cup, 0.75, 420);
      },
      // Flour turns to dough as the water goes in. Past the right amount it goes glossy and slumps.
      applyWater(d) {
        const v = this.water, t = Math.min(1, v / 0.5), wet = Math.min(1, Math.max(0, (v - 0.62) / 0.7));
        d.noodleMat.color.copy(C_FLOUR).lerp(C_DOUGH, t).lerp(C_WET, wet);
        d.noodleMat.roughness = 0.95 - 0.1 * t - 0.65 * wet;
        d.sag = wet;
        this.applyRoll(d);
      },
      waterTick(d, dt) {
        if (this.phase !== 'water') return;
        const target = this.held ? 1 : Math.min(1, this.lean * 1.6);
        this.tip = (this.tip || 0) + (target - (this.tip || 0)) * Math.min(1, dt * 7);
        const tip = pourJug(d.cup, d.cupStream, CUP, V(1.25, 0, SHEET.z - 0.2), this.tip, 1.0);
        const pouring = this.tip > 0.8;
        d.cupStream.visible = pouring;
        if (pouring) {
          this.idle = 0;
          this.told = false;
          this.water += dt * 0.3;
          this.a.set(this.water);
          this.ui.progress(Math.min(0.3, this.water * 0.55));
          this.applyWater(d);
          d.cupStream.position.copy(tip);
          d.cupStream.scale.y = Math.max(0.01, tip.y - 0.15);
          if (Math.random() < dt * 6) N.burst(d.k, V(tip.x, 0.2, tip.z), { n: 3, colors: [U.water, 0xffffff], size: 0.03, up: 0.8, speed: 0.6 });
          if (this.water >= 1.8) this.waterDone(d, this.ui);
          if (this.auto && this.water >= 0.5) this.waterDone(d, this.ui);
        } else if (this.water > 0.05 && !this.held) {
          this.idle += dt;
          if (!this.told) { this.told = true; this.ui.hint('Hold to add more water'); }
          if (this.idle > 1.4) this.waterDone(d, this.ui);
        }
      },
      async waterDone(d, ui) {
        if (this.phase !== 'water') return;
        this.phase = 'mixed';
        this.held = false;
        d.cupStream.visible = false;
        d.k.tickers.delete(this.tick);
        const w = this.a.verdict();
        d.k.fly(d.cup, V(4.8, 0, CUP.z), 500, 0.3).then(() => { d.cup.visible = false; });
        if (this.water >= 1.3) {
          for (let i = 0; i < 6; i++) N.burst(d.k, V(stripX(i), 0.2, SHEET.z), { n: 5, colors: [U.water, 0xE8DDC4], size: 0.04, up: 0.6, speed: 0.6 });
          return ui.ruin({ title: 'The dough is too wet to roll', hint: 'It\u2019s more like batter. Throw it away and start again', objects: d.strips });
        }
        d.dough = w === 'little' ? 'dry' : w === 'much' ? 'wet' : 'right';
        if (d.dough === 'dry') ui.flaw('Dry dough: the noodles crack and break');
        if (d.dough === 'wet') ui.flaw('Wet dough: sticky, gummy noodles');
        this.phase = 'roll';
        ui.hint(d.dough === 'dry' ? 'Crumbly… roll it out anyway' : d.dough === 'wet' ? 'Sticky… roll it out anyway' : 'Pinch out or drag sideways to roll it');
        d.pin = N.rollingPin();
        d.pin.position.set(0, 0.2, SHEET.z);
        d.pin.scale.setScalar(0.001);
        d.k.stage.add(d.pin);
        await pop(d.k, d.pin, 1, 450);
      },
      // The dough starts as a thick narrow slab and rolls out wide and thin. Wet dough slumps flatter.
      applyRoll(d) {
        const r = Math.min(1, this.roll), w = (0.42 + 0.58 * ease.out(r)) * (1 + 0.12 * d.sag);
        d.strips.forEach((s, i) => {
          s.position.x = stripX(i) * w;
          s.scale.set(w, (1 + 2.2 * (1 - r)) * (1 - 0.4 * d.sag), 1);
          s.position.y = 0.02 + 0.07 * (1 - r) * (1 - 0.4 * d.sag);
        });
        if (d.pin) {
          d.pin.position.z = SHEET.z + Math.sin(this.roll * Math.PI * 5) * 0.75;
          d.pin.position.y = 0.2 + 0.14 * (1 - r);
          d.pin.children[0].rotation.x = -this.roll * 30;
        }
      },
      rollBy(d, amt, ui) {
        if (this.phase !== 'roll') return;
        this.roll = Math.min(1, this.roll + amt);
        this.applyRoll(d);
        ui.progress(0.3 + this.roll * 0.2);
        if (Math.random() < 0.15) d.k.puff(V((Math.random() - 0.5) * 2.5, 0.15, SHEET.z), 0.5, 0.4);
        // Dry dough cracks as it is rolled out.
        if (d.dough === 'dry' && this.roll > 0.3 + this.cracks * 0.3 && this.cracks < 3) {
          this.cracks++;
          for (const s of d.strips) for (let j = 0; j < 2; j++) {
            const c = N.crack(0.18 + Math.random() * 0.2);
            c.position.set((Math.random() - 0.5) * SW * 0.6, 0.034, (Math.random() - 0.5) * SL * 0.85);
            s.add(c);
          }
          N.burst(d.k, V(0, 0.15, SHEET.z), { n: 12, colors: [0xF1E6CF, 0xE6D8B8], size: 0.03, up: 1, speed: 1.2 });
        }
        if (this.roll >= 1) this.rolled(d, ui);
      },
      async rolled(d, ui) {
        this.phase = 'cut';
        this.busy = true;
        this.drag = null;
        ui.hint('Drag down to cut a ribbon');
        d.k.fly(d.pin, V(-4.8, 0.2, -1.6), 600, 0.5).then(() => { d.pin.visible = false; });
        d.knife = N.knife();
        d.knife.position.set(this.lineX(d), 0.04, TOP + 0.5);
        d.knife.scale.setScalar(0.001);
        d.groove = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 1), M.mat(0xA88C60, { roughness: 0.9 }));
        d.groove.position.set(this.lineX(d), 0.045, TOP);
        d.groove.scale.z = 0.001;
        d.k.stage.add(d.knife, d.groove);
        await pop(d.k, d.knife, 1, 450);
        this.busy = false;
      },
      lineX(d) { return stripX(5 - d.cuts) - SW / 2; },
      apply(d) {
        const t = Math.min(1, this.t);
        d.knife.position.set(this.lineX(d), 0.04, TOP + 0.5 + t * (SL - 0.4));
        d.groove.position.set(this.lineX(d), 0.045, TOP + (t * SL) / 2);
        d.groove.scale.z = Math.max(0.001, t * SL);
      },
      // A cut ribbon lifts, ripples and falls away onto the pile at the front. Dry ones snap short.
      fall(d, s) {
        const n = d.heap.length;
        d.heap.push(s);
        const from = s.position.clone(), to = V((n % 2 ? 0.12 : -0.12) + (n - 2.5) * 0.03, 0.05 + n * 0.02, 1.3 + n * 0.15);
        const r1 = Math.PI / 2 + (n % 2 ? 0.06 : -0.05);
        const ph = n * 1.7, z0 = s.scale.z, z1 = d.dough === 'dry' ? 0.55 : 1;
        if (d.dough === 'dry') N.burst(d.k, from.clone().setY(0.15), { n: 8, colors: [0xF1E6CF], size: 0.03, up: 1, speed: 1 });
        return d.k.tween(780, (e) => {
          s.position.lerpVectors(from, to, e);
          s.position.y += Math.sin(Math.PI * e) * 0.9;
          s.rotation.y = r1 * e;
          s.scale.z = z0 + (z1 - z0) * e;
          N.wave(s, (0.16 * Math.sin(Math.PI * e) + 0.07 * e) * (d.dough === 'wet' ? 0.4 : 1), ph + e * 5);
        });
      },
      async cut(d, ui) {
        this.busy = true;
        this.drag = null;
        const s = d.strips[5 - d.cuts];
        d.cuts++;
        ui.progress(0.5 + 0.5 * d.cuts / 5);
        if (d.cuts === 1) ui.hint('Keep cutting');
        N.burst(d.k, V(this.lineX(d) + SW / 2, 0.1, TOP + SL - 0.2), { n: 10, colors: [0xFBF7EE, 0xF1E6CF], size: 0.03, up: 1.2, speed: 0.8 });
        d.k.puff(V(this.lineX(d), 0.2, TOP + SL - 0.2), 0.3, 0.5);
        await d.k.tween(160, () => {});
        const falling = this.fall(d, s);
        if (d.cuts < 5) {
          this.t = 0;
          d.groove.scale.z = 0.001;
          await d.k.fly(d.knife, V(this.lineX(d), 0.04, TOP + 0.5), 380, 0.5);
          this.busy = false;
          return;
        }
        d.groove.visible = false;
        d.k.fly(d.knife, V(4.5, 0.2, -1.5), 600, 0.6).then(() => { d.knife.visible = false; });
        await falling;
        await this.fall(d, d.strips[0]);
        ui.next();
      },
      pinch(d, ratio, ui) { if (ratio > 1) this.rollBy(d, (ratio - 1) * 0.7, ui); },
      down(d, e) {
        if (this.phase === 'water') { this.held = true; return; }
        if (this.busy) return;
        this.drag = { z: d.k.point(e, 0.05).z, x: e.clientX };
      },
      move(d, e, ui) {
        if (!this.drag || this.busy) return;
        if (this.phase === 'roll') {
          const dx = Math.abs(e.clientX - this.drag.x);
          this.drag.x = e.clientX;
          this.rollBy(d, dx / (innerWidth * 2.2), ui);
          return;
        }
        if (this.phase !== 'cut') return;
        const z = d.k.point(e, 0.05).z;
        const dz = z - this.drag.z;
        this.drag.z = z;
        if (dz > 0) this.t += dz / (SL * 0.7);
        this.apply(d);
        if (this.t >= 1) this.cut(d, ui);
      },
      up() { if (!this.auto) this.held = false; this.drag = null; },
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      async skip(d, ui) {
        if (this.phase === 'water') {
          if (this.water >= 0.4) this.waterDone(d, ui);
          else { this.auto = true; this.held = true; }
        }
        while (this.phase === 'water' || this.phase === 'mixed') await wait(80);
        if (this.phase === 'roll') {
          await wait(300);
          const from = this.roll;
          await d.k.tween(700, (e) => { this.roll = from + (1 - from) * e - 0.0001; this.applyRoll(d); });
          this.rollBy(d, 1, ui);
        }
        while (d.cuts < 5) {
          if (this.busy) { await wait(120); continue; }
          this.busy = true;
          const from = this.t;
          await d.k.tween(280, (e) => { this.t = from + (1 - from) * e; this.apply(d); });
          await this.cut(d, ui);
        }
      },
      end(d) { this.held = false; d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Boil them',
      hint: 'Tap the noodles into the pot',
      async start(d) {
        const { k } = d;
        this.phase = 'tap';
        this.last = null;
        this.inPot = 0;
        this.landed = 0;
        this.h = null;
        d.pot = N.pot();
        d.pot.position.copy(POT);
        d.pot.scale.setScalar(0.001);
        d.nest = N.nest(d.noodleMat);
        d.nest.position.y = 0.55;
        // Dry dough breaks into short bits; wet dough sticks together in a tight clump.
        d.nest.userData.ribbons.forEach((a) => { a.visible = false; a.userData.s = d.dough === 'dry' ? 0.7 : 1; });
        if (d.dough === 'wet') d.nest.scale.set(0.82, 1.12, 0.82);
        d.pot.add(d.nest);
        d.potBub = N.bubbler(d.pot, { r: 0.9, y: 0.67, size: 0.07 });
        d.potBub.rate = 5;
        k.stage.add(d.pot);
        d.potTick = (dt) => {
          d.potBub.tick(dt);
          if (d.pot.visible && Math.random() < dt * 2.5) k.puff(V(d.pot.position.x, 1.0, d.pot.position.z), 1.2, 0.8);
        };
        k.tickers.add(d.potTick);
        await pop(k, d.pot, 1, 500);
      },
      async drop(d, r, ui) {
        const { k } = d;
        r.userData.inPot = true;
        const i = this.inPot++;
        const from = r.position.clone(), to = V(POT.x + (Math.random() - 0.5) * 0.4, 0.75, POT.z);
        await k.tween(560, (e) => {
          r.position.lerpVectors(from, to, e);
          r.position.y += Math.sin(Math.PI * e) * 1.3;
          r.scale.setScalar(1 - 0.45 * e);
          N.wave(r, 0.05 + 0.12 * Math.sin(Math.PI * e), i + e * 6);
        });
        r.visible = false;
        const a = d.nest.userData.ribbons[i];
        a.visible = true;
        k.tween(380, (e) => a.scale.setScalar(a.userData.s * (0.6 + 0.4 * e)), ease.back);
        d.potBub.burst(10, V(to.x - POT.x, 0, 0));
        N.burst(k, V(to.x, 0.72, to.z), { n: 8, colors: [U.water, 0xffffff], size: 0.035, up: 2, speed: 1 });
        if (++this.landed === 6) this.cookNow(d, ui);
      },
      // From here the noodles cook in real time. Stir if you like; draining is up to the cook.
      cookNow(d, ui) {
        const { k } = d;
        this.phase = 'cook';
        ui.hint('Stir if you like. Drain them when they\u2019re done');
        d.stirrer = new THREE.Group();
        d.stirrer.position.copy(POT);
        const sticks = M.chopsticks();
        sticks.rotation.z = 1.2;
        sticks.position.set(0.5, 1.05, 0);
        d.stirrer.add(sticks);
        d.stirrer.scale.setScalar(0.001);
        k.stage.add(d.stirrer);
        pop(k, d.stirrer, 1, 400);
        this.h = ui.heat({ food: 'udon', kind: 'boil', ruin: 'mushy', cookS: 5, goodS: 3.5, overS: 2.5, objects: [d.nest], action: 'Drain them', look: (t) => this.soggy(d, t) });
        k.tickers.add(this.tick = () => this.cooking(d));
        this.h.done.then((how) => this.drainTime(d, ui, how));
      },
      // Raw to cooked: the ribbons turn pale and silky and the pot bubbles harder.
      cooking(d) {
        const h = this.h;
        if (!h || this.phase !== 'cook') return;
        const c = Math.min(1, h.level);
        d.potBub.rate = 5 + 30 * c;
        if (h.level >= 1) return;
        d.noodleMat.color.copy(C_DOUGH).lerp(C_COOKED, c);
        d.noodleMat.roughness = (d.dough === 'wet' ? 0.6 : 0.85) - 0.5 * c;
      },
      // Overcooked: the ribbons go grey-white and swell up.
      soggy(d, t) {
        d.mush = t;
        for (const r of d.nest.userData.ribbons) { r.material.color.copy(C_COOKED).lerp(C_MUSHY, t); r.material.roughness = 0.35 + 0.4 * t; }
        d.noodleMat.color.copy(C_COOKED).lerp(C_MUSHY, t);
        const b = d.dough === 'wet' ? [0.82, 1.12] : [1, 1];
        d.nest.scale.set(b[0] * (1 + 0.12 * t), b[1] * (1 + 0.4 * t), b[0] * (1 + 0.12 * t));
      },
      angleAt(d, e) { const p = d.k.point(e, 0.6); return Math.atan2(p.z - POT.z, p.x - POT.x); },
      async drainTime(d, ui, how) {
        if (this.phase !== 'cook') return;
        this.phase = 'drain';
        d.k.tickers.delete(this.tick);
        if (how === 'over') ui.flaw('Overcooked: soft, swollen noodles');
        ui.hint('Draining…');
        shrink(d.k, d.stirrer, 300);
        d.strainer = N.strainer();
        d.strainer.position.set(0, 0.62, 0);
        d.strainer.scale.setScalar(0.001);
        d.pot.add(d.strainer);
        await pop(d.k, d.strainer, 1, 400);
        for (let i = 0; i < 2; i++) await this.toss(d);
        d.k.tween(400, (e) => { d.strainer.position.y = 0.62 + 0.6 * e; d.strainer.scale.setScalar(Math.max(0.001, 1 - e)); }).then(() => { d.strainer.visible = false; });
        ui.progress(1);
        ui.next();
      },
      // Toss the noodles up in the strainer: the water shakes off.
      async toss(d) {
        const { k } = d;
        const n0 = d.nest.position.y, r0 = d.nest.rotation.y;
        let dripped = false;
        await k.tween(520, (e) => {
          const up = Math.sin(Math.PI * e);
          d.nest.position.y = n0 + up * 0.75;
          d.nest.rotation.y = r0 + e * 0.8;
          d.nest.rotation.x = up * 0.25;
          d.strainer.position.y = 0.62 + up * 0.3;
          if (e > 0.45 && !dripped) {
            dripped = true;
            N.burst(k, V(POT.x, 1.3, POT.z), { n: 14, colors: [U.water, 0xffffff], size: 0.035, up: 1.5, speed: 1.6, floor: 0.66 });
          }
        }, ease.out);
        d.potBub.burst(12);
      },
      // A flick up lifts them out of the water (once they are cooked).
      flick(d, v) { if (this.phase === 'cook' && v.vy < -300) this.h.takeOff(); },
      down(d, e, ui) {
        if (this.phase === 'tap') {
          const left = d.heap.filter((r) => !r.userData.inPot);
          const p = d.k.point(e, 0);
          // The ribbons lie across the table, so how far up or down the tap is matters most.
          let r = null, bd = 1.2;
          for (const o of left) { const dist = Math.abs(p.z - o.position.z) + 0.2 * Math.abs(p.x - o.position.x); if (dist < bd) { bd = dist; r = o; } }
          if (r) this.drop(d, r, ui);
        } else if (this.phase === 'cook') this.last = this.angleAt(d, e);
      },
      move(d, e) {
        if (this.phase !== 'cook' || this.last == null) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        d.nest.rotation.y -= da;
        d.stirrer.rotation.y -= da;
      },
      up() { this.last = null; },
      // Only putting them in can be done for the cook: the timing is theirs.
      async skip(d, ui) {
        while (this.phase === 'tap' && this.inPot < 6) {
          const r = d.heap.find((x) => !x.userData.inPot);
          if (r) this.drop(d, r, ui);
          await wait(r ? 140 : 100);
        }
      },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Batter the tempura',
      hint: 'Pick what to fry. Hold the bowl to whisk in flour',
      async start(d, ui) {
        const { k } = d;
        this.drag = null;
        this.placed = 0;
        this.done = false;
        this.phase = 'prep';
        this.held = false;
        this.auto = false;
        d.batterV = 0.1;
        k.tickers.delete(d.potTick);
        k.fly(d.pot, V(5.5, 0, -1.2), 650, 0.3).then(() => { d.pot.visible = false; });
        this.a = ui.amount({ label: 'Batter', ideal: [0.4, 0.65] });
        this.a.set(d.batterV);
        d.batter = M.bowl(0.95);
        d.batterTop = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 12), M.mat(U.batter, { roughness: 0.55, transparent: true, opacity: 0.6 }));
        d.batterTop.scale.set(1, 0.08, 1);
        d.batterTop.position.y = 0.44;
        d.batter.add(d.batterTop);
        d.whisk = M.chopsticks();
        d.whisk.rotation.z = 1.2;
        d.whisk.position.set(0.3, 0.95, 0);
        d.whisk.visible = false;
        d.batter.add(d.whisk);
        d.batter.position.copy(BATTER);
        d.batter.scale.setScalar(0.001);
        d.tray = N.tray();
        d.tray.position.copy(TRAY);
        d.tray.scale.setScalar(0.001);
        k.stage.add(d.batter, d.tray);
        this.applyBatter(d);
        ui.choices([...FRY.map((f) => ({ ...f, make: () => make(f.id) })), DONE], (id) => (id === 'done' ? this.prepDone(d, ui) : this.add(d, id)));
        k.tickers.add(this.tick = (dt) => this.whisking(d, dt));
        pop(k, d.tray, 1, 450);
        await pop(k, d.batter, 1, 450);
      },
      // Thin batter is watery and see-through; thick batter is pale and stands up in lumps.
      applyBatter(d) {
        const v = d.batterV, m = d.batterTop.material;
        m.opacity = Math.min(1, 0.45 + 0.55 * Math.min(1, v / 0.45));
        m.color.setHex(U.batter).lerp(new THREE.Color(0xFFFBF0), Math.min(1, Math.max(0, v - 0.6)));
        m.roughness = 0.4 + 0.4 * Math.min(1, v);
        d.batterTop.scale.y = 0.08 + 0.12 * Math.max(0, v - 0.6);
      },
      whisking(d, dt) {
        if (this.phase !== 'prep') return;
        d.whisk.visible = this.held;
        if (!this.held) return;
        d.batterV += dt * 0.3;
        this.a.set(d.batterV);
        this.applyBatter(d);
        d.batter.rotation.y += dt * 6;
        if (Math.random() < dt * 10) d.k.puff(V(BATTER.x + (Math.random() - 0.5) * 0.6, 0.7, BATTER.z), 0.4, 0.35, 0xFFFDF5);
        if (this.auto && d.batterV >= 0.52) { this.held = false; this.auto = false; }
      },
      // Lay the row of things to fry out again for however many there are.
      layout(d) {
        const n = d.items.length, s = itemScale(n);
        d.items.forEach((it, i) => {
          it.userData.i = i;
          it.userData.home = V(rowX(i, n), LIFT[it.userData.kind] - 0.04, BACK_Z);
          if (it.userData.placedOnce) { d.k.fly(it, it.userData.home, 300, 0.1); d.k.tween(300, (e) => it.scale.setScalar(it.scale.x + (s - it.scale.x) * e)); }
        });
      },
      add(d, kind) {
        if (this.phase !== 'prep') return;
        const it = make(kind);
        it.userData.kind = kind;
        it.rotation.y = d.items.length % 2 ? 0.15 : -0.15;
        it.scale.setScalar(0.001);
        d.k.stage.add(it);
        d.items.push(it);
        this.layout(d);
        it.position.copy(it.userData.home);
        it.userData.placedOnce = true;
        pop(d.k, it, itemScale(d.items.length));
        this.ui.progress(Math.min(0.4, d.items.length * 0.1));
      },
      prepDone(d, ui) {
        if (this.phase !== 'prep') return;
        if (!d.items.length) return ui.hint('Pick something to fry first');
        this.phase = 'dip';
        this.held = false;
        d.whisk.visible = false;
        const w = this.a.verdict();
        if (w === 'little') ui.flaw('Thin batter: pale, soggy tempura');
        if (w === 'much') ui.flaw('Thick batter: heavy, doughy tempura');
        ui.choicesDone();
        ui.hint('Drag each one through the batter');
      },
      // The coat is as thick as the batter: thin batter barely clings, thick batter blobs on.
      coat(d, it) {
        if (it.userData.coated) return;
        it.userData.coated = true;
        const c = it.userData.coat, v = d.batterV;
        c.userData.base.multiplyScalar(Math.min(1.8, 0.75 + 0.5 * v));
        const op = Math.min(1, 0.4 + 0.6 * Math.min(1, v / 0.4));
        if (op < 1 || it.userData.opacity < 1) {
          it.userData.opacity = Math.min(it.userData.opacity, op);
          c.material.transparent = true;
          c.material.opacity = it.userData.opacity;
        }
        c.visible = true;
        d.k.tween(340, (e) => c.scale.copy(c.userData.base).multiplyScalar(Math.max(0.001, e)), ease.back);
        N.burst(d.k, V(BATTER.x, 0.55, BATTER.z), { n: v > 0.7 ? 14 : 7, colors: [U.batter], size: 0.04, up: 0.8, speed: 0.6, floor: 0.4 });
      },
      async toTray(d, it, ui) {
        if (it.userData.onTray) return;
        it.userData.onTray = true;
        turn(d.k, it, new THREE.Euler(0, 0, 0), 450);
        await d.k.fly(it, traySpot(it, d.items.length), 450, 0.6);
        this.placed++;
        ui.progress(0.4 + 0.6 * this.placed / d.items.length);
        if (this.placed === d.items.length && !this.done) { this.done = true; ui.next(); }
      },
      async autoDip(d, it, ui) {
        it.userData.dipping = true;
        await d.k.fly(it, V(BATTER.x, 0.62, BATTER.z), 420, 0.5);
        await d.k.fly(it, V(BATTER.x, 0.42, BATTER.z + 0.1), 200, 0);
        this.coat(d, it);
        await d.k.fly(it, V(BATTER.x, 0.65, BATTER.z + 0.2), 240, 0);
        await this.toTray(d, it, ui);
      },
      down(d, e) {
        if (this.phase === 'prep') { this.held = true; return; }
        if (this.phase !== 'dip') return;
        const p = d.k.point(e, 0.05);
        const it = nearest(d.items.filter((x) => !x.userData.onTray && !x.userData.dipping), p, 0.9);
        this.drag = it ? { it, x: e.clientX, y: e.clientY, moved: false } : null;
      },
      move(d, e) {
        const g = this.drag;
        if (!g) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
        if (!g.moved) return;
        const p = d.k.point(e, 0.5);
        const inBowl = flat(p, BATTER) < 0.72;
        g.it.position.set(p.x, inBowl ? 0.45 : 0.5, p.z);
        if (inBowl) this.coat(d, g.it);
      },
      up(d, e, ui) {
        if (!this.auto) this.held = false;
        const g = this.drag;
        this.drag = null;
        if (!g) return;
        if (!g.moved) this.autoDip(d, g.it, ui);
        else if (g.it.userData.coated) this.toTray(d, g.it, ui);
        else d.k.fly(g.it, g.it.userData.home, 380, 0.3);
      },
      async skip(d, ui) {
        this.drag = null;
        if (this.phase === 'prep') {
          if (!d.items.length) for (const kind of KINDS) { this.add(d, kind); await wait(120); }
          if (d.batterV < 0.4) { this.auto = true; this.held = true; while (this.auto) await wait(60); }
          await wait(200);
          this.prepDone(d, ui);
        }
        for (const it of d.items.filter((x) => !x.userData.onTray && !x.userData.dipping)) {
          if (it.userData.coated) this.toTray(d, it, ui); else this.autoDip(d, it, ui);
          await wait(220);
        }
      },
      end(d) { this.held = false; d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Fry the tempura',
      hint: 'Drag or tap them into the oil',
      async start(d) {
        const { k } = d;
        this.phase = 'wait';
        this.inOil = 0;
        this.drag = null;
        this.h = null;
        k.fly(d.batter, V(-5.5, 0, -0.1), 650, 0.3).then(() => { d.batter.visible = false; });
        d.fryer = N.fryer();
        d.fryer.position.copy(FRYER);
        d.fryer.scale.setScalar(0.001);
        d.oilBub = N.bubbler(d.fryer, { r: 1.05, y: 0.47, color: 0xFBE6A6, size: 0.05 });
        d.oilBub.rate = 2;
        k.stage.add(d.fryer);
        d.fryTick = (dt) => this.tick(d, dt);
        k.tickers.add(d.fryTick);
        await pop(k, d.fryer, 1, 500);
        if (this.phase === 'wait') this.phase = 'drop';
      },
      async drop(d, it, ui) {
        const { k } = d;
        it.userData.inOil = true;
        const n = d.items.length;
        const [x, z, r] = frySlot(it.userData.i, n);
        turn(k, it, new THREE.Euler(0, r, 0), 420);
        await k.fly(it, V(FRYER.x + x, 0.43, FRYER.z + z), 420, 0.8);
        d.oilBub.burst(14, V(x, 0, z));
        N.burst(k, V(FRYER.x + x, 0.5, FRYER.z + z), { n: 6, colors: [U.oil], size: 0.03, up: 1.6, speed: 0.9 });
        this.inOil++;
        ui.progress(this.inOil / n);
        if (this.inOil === n) this.fryNow(d, ui);
      },
      // In the oil they cook in real time: golden, then dark, then burnt.
      fryNow(d, ui) {
        this.phase = 'cook';
        ui.hint('Lift them out when they\u2019re golden');
        this.h = ui.heat({ food: 'tempura', kind: 'burn', ruin: 'burnt', cookS: 5, goodS: 3.5, overS: 2.5, objects: d.items, action: 'Lift them out' });
        this.h.done.then((how) => this.finish(d, ui, how));
      },
      tick(d, dt) {
        d.oilBub.tick(dt);
        if (this.phase !== 'cook') return;
        d.oilBub.rate = 70;
        const lv = this.h.level, now = performance.now();
        d.items.forEach((it, i) => {
          if (lv < 1) N.fry(it, lv);
          it.position.y = 0.43 + 0.04 * Math.min(1, lv) + Math.sin(now / 90 + i * 2) * 0.012;
        });
        if (Math.random() < dt * 6) N.burst(d.k, V(FRYER.x + (Math.random() - 0.5) * 1.4, 0.5, FRYER.z + (Math.random() - 0.5) * 1.2), { n: 3, colors: [U.oil], size: 0.025, up: 1.4, speed: 0.6, life: 0.4 });
      },
      async finish(d, ui, how) {
        if (this.phase !== 'cook') return;
        this.phase = 'done';
        d.oilBub.rate = 3;
        if (how === 'over') ui.flaw('Fried too long: dark and bitter');
        const { k } = d;
        pop(k, d.tray.userData.paper, 1, 350);
        for (const it of d.items) {
          turn(k, it, new THREE.Euler(0, 0, 0), 450);
          k.fly(it, traySpot(it, d.items.length), 520, 1.0);
          await wait(120);
        }
        await wait(600);
        ui.next();
      },
      // A flick up lifts the basket out (once they are cooked).
      flick(d, v) { if (this.phase === 'cook' && v.vy < -300) this.h.takeOff(); },
      down(d, e) {
        if (this.phase !== 'drop') return;
        const p = d.k.point(e, 0.05);
        const it = nearest(d.items.filter((x) => !x.userData.inOil), p, 0.9);
        this.drag = it ? { it, x: e.clientX, y: e.clientY, moved: false } : null;
      },
      move(d, e) {
        const g = this.drag;
        if (!g) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
        if (!g.moved) return;
        const p = d.k.point(e, 0.7);
        g.it.position.set(p.x, 0.7, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g) return;
        if (!g.moved || flat(g.it.position, FRYER) < 1.4) this.drop(d, g.it, ui);
        else d.k.fly(g.it, traySpot(g.it, d.items.length), 350, 0.3);
      },
      // Only putting them in can be done for the cook: the timing is theirs.
      async skip(d, ui) {
        this.drag = null;
        while (this.phase === 'wait') await wait(60);
        if (this.phase === 'drop') {
          for (const it of d.items.filter((x) => !x.userData.inOil)) { this.drop(d, it, ui); await wait(160); }
        }
      }
    },
    {
      title: 'Pour the dashi',
      hint: 'Hold to pour. Let go when it looks right',
      hintTilt: 'Tilt your phone to pour, or press and hold',
      async start(d, ui) {
        const { k } = d;
        this.v = 0;
        this.held = false;
        this.auto = false;
        this.tipped = 0;
        this.lean = 0;
        this.idle = 0;
        this.finished = true;
        k.tickers.delete(d.fryTick);
        k.fly(d.fryer, V(5.5, 0, -0.9), 650, 0.3).then(() => { d.fryer.visible = false; });
        this.a = ui.amount({ label: 'Dashi', ideal: [0.7, 1.05] });
        d.bowl = N.udonBowl();
        d.bowl.position.copy(BOWL);
        d.bowl.scale.setScalar(0.001);
        k.stage.add(d.bowl);
        await pop(k, d.bowl, 1, 500);
        // The pot comes back and the noodles tumble into the bowl.
        d.pot.visible = true;
        d.pot.position.set(5.5, 0, -1.6);
        d.pot.scale.setScalar(0.6);
        await k.fly(d.pot, V(1.95, 0, -1.75), 500, 0.2);
        k.stage.attach(d.nest);
        const s0 = d.nest.scale.clone(), s1 = d.dough === 'wet' ? V(0.82, 1.12, 0.82) : V(1, 1, 1);
        if (d.mush) s1.multiply(V(1 + 0.12 * d.mush, 1 + 0.4 * d.mush, 1 + 0.12 * d.mush));
        k.tween(600, (e) => d.nest.scale.lerpVectors(s0, s1, e));
        k.tween(600, (e) => { d.nest.rotation.z = Math.sin(Math.PI * e) * 0.5; });
        await k.fly(d.nest, V(BOWL.x, 0.34, BOWL.z), 600, 1.2);
        d.bowl.attach(d.nest);
        k.fly(d.pot, V(5.5, 0, -1.6), 500, 0.2).then(() => { d.pot.visible = false; });
        d.pitcher = N.pitcher();
        d.pitcher.position.copy(PITCHER);
        d.pitcher.scale.setScalar(0.001);
        d.stream = N.stream();
        k.stage.add(d.pitcher, d.stream);
        await pop(k, d.pitcher);
        this.finished = false;
        d.pourTick = (dt) => this.pourTick(d, dt);
        k.tickers.add(d.pourTick);
      },
      pourTick(d, dt) {
        const p = d.pitcher;
        // Holding pours at once; tilting the phone tips the jug as far as the phone leans.
        const want = this.finished ? 0 : this.held ? 1 : this.tipped;
        this.lean += (want - this.lean) * Math.min(1, dt * 7);
        const tip = pourJug(p, d.stream, PITCHER, V(PITCHER.x - 0.5, 0, BOWL.z), this.lean);
        const pouring = !this.finished && want > 0.8 && this.lean > 0.8;
        d.stream.visible = pouring;
        if (pouring) {
          this.idle = 0;
          this.told = false;
          this.v += dt * 0.42;
          this.a.set(this.v);
          this.ui.progress(Math.min(1, this.v / 0.9));
          const level = Math.min(N.BOWL_TOP - 0.01, dashiY(this.v));
          N.setBroth(d.bowl, level);
          d.nest.position.y = 0.34 + 0.19 * Math.min(1.2, this.v);
          d.stream.position.copy(tip);
          d.stream.scale.y = Math.max(0.01, tip.y - level);
          if (Math.random() < dt * 5) d.k.puff(V(BOWL.x, 0.9, BOWL.z), 1.2, 0.8);
          if (dashiY(this.v) >= SPILL) return this.spill(d);
          if (this.auto && this.v >= 0.88) this.finish(d);
        } else if (!this.finished && this.v > 0.15 && !this.held) {
          this.idle += dt;
          if (!this.told) { this.told = true; this.ui.hint('Hold to pour more'); }
          if (this.idle > 1.6) this.finish(d);
        }
      },
      // Dashi runs over the rim and across the table.
      async spill(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        d.stream.visible = false;
        const { k } = d;
        k.tickers.delete(d.pourTick);
        N.setBroth(d.bowl, N.BOWL_TOP - 0.01);
        k.fly(d.pitcher, V(4.8, 0, 0.3), 500, 0.2).then(() => { d.pitcher.visible = false; });
        d.puddle = N.puddle(U.broth);
        d.puddle.position.set(BOWL.x, 0.012, BOWL.z);
        d.puddle.scale.setScalar(1.25);
        k.stage.add(d.puddle);
        for (let i = 0; i < 6; i++) k.puff(V(BOWL.x, 1, BOWL.z), 1.6, 0.8);
        await k.tween(800, (e) => d.puddle.scale.setScalar(1.25 + e), ease.out);
        this.ui.ruin({ title: 'The bowl overflowed', hint: 'Way too much dashi. Throw it away and start again', objects: [d.bowl, d.puddle] });
      },
      async finish(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        d.stream.visible = false;
        d.dashiV = this.v;
        const w = this.a.verdict();
        if (w === 'little') this.ui.flaw('Not much dashi: the noodles sit dry');
        if (w === 'much') this.ui.flaw('Too much dashi: the tempura went soggy');
        for (let i = 0; i < 8; i++) d.k.puff(V(BOWL.x, 0.9, BOWL.z), 1.6, 1);
        await wait(450);
        d.k.tickers.delete(d.pourTick);
        await d.k.fly(d.pitcher, V(4.8, 0, 0.3), 500, 0.2);
        d.pitcher.visible = false;
        this.ui.next();
      },
      tilt(d, { x, y }) { this.tipped = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(y)) - 0.1) / 0.35)); },
      down() { if (!this.finished) this.held = true; },
      up() { if (!this.auto) this.held = false; },
      async skip(d) {
        while (this.finished && !d.pourTick) await wait(80);
        if (this.finished) return;
        if (this.v >= 0.88) return this.finish(d);
        this.auto = true;
        this.held = true;
      },
      end() { this.held = false; this.tipped = 0; }
    },
    {
      title: 'Top it',
      hint: 'Tap each topping to add it',
      async start(d) {
        const { k } = d;
        this.count = 0;
        this.jobs = [];
        this.done = false;
        this.phase = 'top';
        this.shakes = 0;
        this.sprinkling = false;
        this.queued = false;
        d.steam = bowlTick(d);
        k.tickers.add(d.steam);
        toppings(d, false);
        d.dish = N.saucer();
        d.dish.position.copy(ONION);
        d.pile = d.onions.clone();
        d.pile.position.y = 0.06;
        d.pile.visible = true;
        d.dish.add(d.pile);
        d.board = N.board();
        d.board.position.copy(BOARD);
        d.kama.position.set(BOARD.x, 0.0, BOARD.z);
        d.kama.rotation.y = 0.2;
        d.gourd = N.gourd();
        d.gourd.position.copy(GOURD);
        this.targets = [
          ...d.items.map((it) => ({ kind: 'tempura', it, at: it.position })),
          { kind: 'onion', at: ONION },
          { kind: 'kama', at: BOARD }
        ];
        for (const o of [d.dish, d.board, d.gourd]) { o.scale.setScalar(0.001); k.stage.add(o); }
        pop(k, d.dish, 1.1);
        pop(k, d.board);
        await pop(k, d.gourd, 1.2);
        d.kama.visible = true;
        await pop(k, d.kama);
      },
      async act(d, t) {
        const { k } = d;
        t.done = true;
        if (t.kind === 'tempura') {
          const n = d.items.length;
          const { pos, rot } = leanPose(t.it.userData.i, n);
          // Too much dashi: the tempura sinks into it and goes soggy.
          const soggy = d.dashiV > 1.05;
          if (soggy) pos.y -= 0.14;
          t.it.userData.inBowl = true;
          turn(k, t.it, rot, 520);
          const s0 = t.it.scale.x, s1 = n > 4 ? Math.max(0.7, 4 / n) : 1;
          k.tween(520, (e) => t.it.scale.setScalar(s0 + (s1 - s0) * e));
          await k.fly(t.it, pos, 520, 0.9);
          if (soggy) t.it.traverse((m) => { if (m.isMesh && m.material && m.material.color) m.material.color.multiplyScalar(0.86); });
        } else if (t.kind === 'onion') {
          d.pile.visible = false;
          d.onions.visible = true;
          const rings = d.onions.children;
          await Promise.all(rings.map(async (r, j) => {
            const home = r.position.clone();
            const start = d.onions.worldToLocal(d.pile.localToWorld(home.clone()));
            r.position.copy(start);
            await wait(j * 18);
            await k.fly(r, home, 480, 0.7);
          }));
          await shrink(k, d.dish);
        } else if (t.kind === 'kama') {
          turn(k, d.kama, new THREE.Euler(0, -0.45, 0), 500);
          await k.fly(d.kama, V(BOWL.x + 0.5, BROTH - 0.035, BOWL.z + 0.36), 500, 0.9);
          await shrink(k, d.board);
        }
      },
      // Last of all the shichimi: the gourd tips over the bowl, and each shake of the phone (or tap)
      // sprinkles some on, as much as the cook likes.
      async shakeTime(d, ui) {
        const { k } = d;
        const g = d.gourd;
        await k.fly(g, V(BOWL.x + 0.55, 1.45, BOWL.z + 0.25), 450, 0.4);
        await turn(k, g, new THREE.Euler(0, 0, 2.3), 250);
        d.specks.visible = true;
        d.specks.children.forEach((sp) => { sp.userData.home = sp.position.clone(); sp.visible = false; });
        this.phase = 'shake';
        this.a = ui.amount({ label: 'Shichimi', ideal: [0.25, 0.7] });
        this.shookAt = performance.now();
        ui.hint(ui.tilting ? 'Shake your phone to add shichimi. Stop when it\u2019s enough' : 'Tap to shake on shichimi. Stop when it\u2019s enough');
        // With no shake for a while, that is all the shichimi they want.
        const check = () => {
          if (this.phase !== 'shake') return;
          const quiet = performance.now() - this.shookAt;
          if (!this.sprinkling && quiet > (this.shakes ? 2200 : 6000)) return this.finish(d, ui);
          setTimeout(check, 250);
        };
        setTimeout(check, 250);
      },
      async sprinkle(d, ui) {
        if (this.phase !== 'shake') return;
        // A tap or shake while the last pinch is still falling counts too: it goes on next.
        if (this.sprinkling) { this.queued = true; return; }
        this.sprinkling = true;
        const { k } = d;
        const g = d.gourd;
        const all = d.specks.children, n = 15;
        let some = all.slice(this.shakes * n, (this.shakes + 1) * n);
        // Past the jar's first pinches, every shake adds a fresh pinch of flakes.
        if (some.length < n) {
          const more = N.specks(n, 0.42);
          more.position.copy(d.specks.position);
          d.bowl.add(more);
          more.children.forEach((sp) => { sp.userData.home = sp.position.clone(); sp.visible = false; });
          some = more.children;
        }
        const start = some[0].parent.worldToLocal(g.localToWorld(V(0, 0.56, 0)));
        k.tween(450, (e) => { g.rotation.z = 2.3 + Math.sin(e * Math.PI * 4) * 0.3; g.position.y = 1.45 + Math.sin(e * Math.PI * 4) * 0.08; });
        this.shakes++;
        this.a.set(this.shakes * 0.17);
        ui.progress(Math.min(1, (6 + this.shakes) / 9));
        await Promise.all(some.map((sp, j) => wait(j * 12).then(() => { sp.position.copy(start); sp.visible = true; return k.fly(sp, sp.userData.home, 340, 0.1); })));
        this.shookAt = performance.now();
        this.sprinkling = false;
        if (this.queued) { this.queued = false; this.sprinkle(d, ui); }
      },
      async finish(d, ui) {
        if (this.phase !== 'shake' || this.done) return;
        this.done = true;
        this.phase = 'done';
        if (this.a.verdict() === 'much') ui.flaw('Too much shichimi: very spicy');
        // The last step: nothing comes after it to put the meter away.
        this.a.done();
        const { k } = d;
        const g = d.gourd;
        await turn(k, g, new THREE.Euler(0, 0, 0), 250);
        k.fly(g, GOURD, 400, 0.4).then(() => shrink(k, g));
        await k.fly(d.tray, V(0, 0, 5), 500, 0.2);
        d.tray.visible = false;
        ui.next();
      },
      shake(d, strength, ui) { this.sprinkle(d, ui); },
      async run(d, t, ui) {
        this.count++;
        ui.progress(this.count / (this.targets.length + 3));
        const job = this.act(d, t, ui);
        this.jobs.push(job);
        if (this.count < this.targets.length) return;
        await Promise.all(this.jobs);
        this.shakeTime(d, ui);
      },
      down(d, e, ui) {
        if (this.phase === 'shake') return this.sprinkle(d, ui);
        if (this.phase !== 'top') return;
        const p = d.k.point(e, 0.1);
        const t = nearest(this.targets.filter((x) => !x.done), p, 1.25, (x) => x.at);
        if (t) this.run(d, t, ui);
      },
      async skip(d, ui) {
        for (const t of this.targets.filter((x) => !x.done)) { this.run(d, t, ui); await wait(260); }
        while (this.phase === 'top') await wait(100);
        while (this.phase === 'shake' && this.shakes < 3) {
          if (!this.sprinkling) await this.sprinkle(d, ui);
          else await wait(100);
        }
        this.finish(d, ui);
      }
    }
  ],

  // The table once cooking is done: the bowl steaming, chopsticks ready.
  async serve(d) {
    d.sticks = M.chopsticks();
    d.sticks.position.set(0.3, 0.02, 1.55);
    d.sticks.rotation.y = 0.12;
    d.sticks.scale.setScalar(0.001);
    d.k.stage.add(d.sticks);
    await pop(d.k, d.sticks, 1);
    if (!d.steam) { d.steam = bowlTick(d); d.k.tickers.add(d.steam); }
  },

  // Everything cooked and in the bowl at once, for someone opening a gift.
  setupServed(k) {
    const d = { k, strips: [], heap: [], items: [] };
    d.noodleMat = N.noodleMat(U.cooked, 0.3);
    d.bowl = N.udonBowl();
    d.bowl.position.copy(BOWL);
    k.stage.add(d.bowl);
    d.nest = N.nest(d.noodleMat);
    d.nest.position.y = 0.53;
    d.bowl.add(d.nest);
    N.setBroth(d.bowl, BROTH);
    for (let i = 0; i < 4; i++) {
      const it = make(KINDS[i]);
      N.fry(it, 1);
      const { pos, rot } = leanPose(i);
      it.position.copy(pos);
      it.rotation.copy(rot);
      it.userData.i = i;
      it.userData.inBowl = true;
      k.stage.add(it);
      d.items.push(it);
    }
    toppings(d, true);
    d.sticks = M.chopsticks();
    d.sticks.position.set(0.3, 0.02, 1.55);
    d.sticks.rotation.y = 0.12;
    k.stage.add(d.sticks);
    return d;
  },

  // Lid on, then an indigo cloth gathered up and knotted on top.
  async wrap(d, instant = false) {
    const { k } = d;
    if (d.steam) k.tickers.delete(d.steam);
    if (!d.lid) { d.lid = N.bowlLid(); k.stage.add(d.lid); }
    if (!d.cloth) { d.cloth = N.furoshiki(); d.cloth.position.copy(BOWL); k.stage.add(d.cloth); }
    const { cloth, knot } = d.cloth.userData;
    d.lid.visible = d.cloth.visible = true;
    if (instant) {
      d.lid.position.set(BOWL.x, N.BOWL_TOP - 0.02, BOWL.z);
      cloth.scale.set(1, 1, 1);
      knot.scale.setScalar(1);
      return;
    }
    cloth.scale.set(1, 0.001, 1);
    knot.scale.setScalar(0.001);
    d.lid.position.set(2.6, 0, 1.4);
    await k.fly(d.lid, V(BOWL.x, N.BOWL_TOP - 0.02, BOWL.z), 600, 1.4);
    await k.tween(650, (e) => cloth.scale.set(1 + 0.15 * (1 - e), Math.max(0.001, e), 1 + 0.15 * (1 - e)), ease.out);
    await k.tween(450, (e) => knot.scale.setScalar(Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    const { k } = d;
    const { cloth, knot } = d.cloth.userData;
    await k.tween(350, (e) => knot.scale.setScalar(Math.max(0.001, 1 - e)));
    await k.tween(550, (e) => cloth.scale.set(1 + 0.2 * e, Math.max(0.001, 1 - e), 1 + 0.2 * e), ease.inOut);
    d.cloth.visible = false;
    for (let i = 0; i < 12; i++) k.puff(V(BOWL.x, 1, BOWL.z), 1.8, 1.2);
    await k.fly(d.lid, V(3.2, 0.1, 1.0), 650, 1.4);
    d.lid.visible = false;
    d.steam = bowlTick(d);
    k.tickers.add(d.steam);
  },

  eatables(d) {
    const noodles = d.nest ? d.nest.userData.bites : [];
    return [...d.items.filter((x) => x.userData.inBowl), ...noodles].filter((x) => x.visible && !x.userData.eaten);
  },

  async bite(d, piece) {
    const { k } = d;
    piece.userData.eaten = true;
    const sticks = d.sticks;
    const home = sticks.position.clone(), r0 = sticks.rotation.clone();
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    sticks.rotation.set(0, 0, 0);
    if (piece.userData.kind === 'noodle') {
      // Pick up one wide ribbon: it pulls out of the broth, long and wavy, and drips.
      const a = piece.children[0], pos = a.geometry.attributes.position;
      const at = a.localToWorld(V(0, 0, 0).fromBufferAttribute(pos, Math.floor(pos.count / 2)));
      await k.fly(sticks, V(at.x + 0.9, 0.9, at.z), 300, 0.4);
      piece.visible = false;
      const s = N.strand(d.noodleMat);
      s.position.set(at.x, BROTH, at.z);
      s.scale.set(1, 0.02, 1);
      k.stage.add(s);
      await k.tween(650, (e) => {
        s.scale.y = Math.max(0.02, e);
        s.position.y = BROTH + 1.5 * e + 0.1 * e;
        s.rotation.x = -0.45 * e;
        sticks.position.set(at.x + 0.9, s.position.y + 0.05, at.z);
      }, ease.out);
      for (let i = 0; i < 3; i++) N.burst(k, V(at.x, BROTH + 0.15, at.z), { n: 2, colors: [U.broth], size: 0.03, up: 0.1, speed: 0.1, floor: BROTH, life: 0.5 });
      await wait(200);
      k.fly(sticks, mouth.clone().add(V(0.9, 0.3, 0)), 450, 0.3);
      await k.fly(s, mouth.clone().add(V(0, 0.8, 0)), 450, 0.3, easeIn);
      s.visible = false;
    } else {
      // Lift a piece of tempura, crunch, crumbs fall, then the rest.
      const at = piece.position.clone();
      await k.fly(sticks, V(at.x + 0.9, at.y + 0.3, at.z), 300, 0.4);
      const lift = V(at.x * 0.6, 1.9, at.z + 0.9);
      turn(k, piece, new THREE.Euler(0, 0.3, 0.15), 380);
      k.fly(sticks, V(lift.x + 0.9, lift.y + 0.15, lift.z), 380, 0.2);
      await k.fly(piece, lift, 380, 0.2);
      const head = piece.localToWorld(V(-0.3, 0, 0));
      N.burst(k, head, { n: 16, colors: [U.fried, 0xC98A2E, U.batter], size: 0.035, up: 1.2, speed: 1.4 });
      const s0 = piece.scale.x;
      await k.tween(180, (e) => { piece.scale.x = s0 * (1 - 0.4 * e); }, ease.out);
      await wait(260);
      k.fly(sticks, mouth.clone().add(V(0.9, 0.3, 0)), 420, 0.3);
      await k.fly(piece, mouth, 420, 0.3, easeIn);
      N.burst(k, piece.position.clone().lerp(at, 0.5), { n: 6, colors: [U.fried], size: 0.03, up: 0.5, speed: 1 });
      piece.visible = false;
    }
    await k.fly(sticks, home, 350, 0.3);
    sticks.rotation.copy(r0);
  }
};
