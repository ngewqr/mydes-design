// Pancakes: put in as much flour, milk and egg as you like and whisk it, pour three pancakes as big
// as you like, cook and flip them in real time, take them off onto a plate, pour on as much syrup as
// you like and pile on toppings. Runny batter spreads thin, thick batter is lumpy, too much in the
// pan stays raw in the middle, an early flip tears and a late one burns. Eaten wedge by wedge.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as PM from './pancakes-models.js';
import { TOPPINGS } from './extras.js';

const { R, H, S } = PM;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const easeIn = (t) => t * t * t;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const shrink = (k, obj, ms = 300) => { const s = obj.scale.x; return k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * (1 - e)))).then(() => { obj.visible = false; }); };

const BOWL = V(0, 0, -0.1);          // the mixing bowl, step 1
const BOWL_S = 1.45;
const SMALL = 0.55;                   // the bowl while it pours
const REST = V(1.75, 0, 1.45);        // where the small bowl waits beside the pan
const PAN = V(0, 0, -0.35);
const PAN_BACK = V(0, 0, -1.25);
const SPOTS = [V(0, 0, -0.72), V(-0.63, 0, 0.36), V(0.63, 0, 0.36)];
const PLATE = V(0, 0, 1.5);
const SERVE = V(0, 0, 0.15);
const SERVE_S = 1.4;
const BASE = 0.075;                    // plate floor, in stack units
const STEP = 0.14;                     // one pancake in the stack
const TOPY = BASE + STEP * 2 + H;      // top of a nicely made stack
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// Batter: what each tap adds, and the band that works (flour and milk in scoops, eggs 0.3 each).
const ADD = { flour: 0.15, milk: 0.15, egg: 0.3 };
const IDEAL = { flour: [0.45, 0.75], milk: [0.45, 0.75], egg: [0.28, 0.62] };
const POUR = [0.45, 0.75];             // one pancake's worth of batter
const SYRUP = [0.35, 0.8];
const TOPS = [0.24, 0.8];              // toppings, 0.08 a piece
const SYRUPS = { maple: 0xA35E1C, honey: 0xE0A22A, choc: 0x4A2414 };
const JUG = V(1.8, 0, -1.0);
const BUTTER = V(-1.75, 0, 1.6);
const BERRIES = V(-1.8, 0, -0.95);

// The bowl hangs from a pivot at its pouring lip, so tilting the pivot pours.
function placeBowl(d, center, s) {
  d.pivot.scale.setScalar(s);
  d.pivot.position.set(center.x - 1.1 * s, 0.62 * s, center.z);
}

// The batter level in the bowl, from full (0) to empty (1).
function setLevel(d, used) {
  const y = 0.43 - 0.27 * used;
  const { pool } = d.mix.userData;
  pool.position.y = y;
  pool.scale.setScalar(PM.innerR(y) - 0.02);
}

const spotWorld = (i) => PAN.clone().add(SPOTS[i]);
const wedgeDir = (phi) => V(Math.sin(phi), 0, Math.cos(phi));

// Groups every part of the stack (pancake sectors, syrup, drips, berries) into six wedges.
function makeWedges(d) {
  d.k.stage.updateMatrixWorld(true);
  const items = [];
  d.stack.traverse((o) => { if (o.userData.phiC != null && !o.userData.wedge) items.push(o); });
  d.wedges = [];
  for (let w = 0; w < 6; w++) {
    const g = new THREE.Group();
    g.userData = { wedge: true, phiC: (w + 0.5) * S };
    d.stack.add(g);
    d.wedges.push(g);
  }
  const v = new THREE.Vector3();
  for (const o of items) {
    let a;
    if (o.userData.byPos) a = Math.atan2(o.position.x, o.position.z);
    else { v.copy(wedgeDir(o.userData.phiC)).transformDirection(o.parent.matrixWorld); a = Math.atan2(v.x, v.z); }
    a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    d.wedges[Math.floor(a / S) % 6].attach(o);
    // Which cut line a face sits on, in the stack's own angles.
    if (o.userData.face) { v.set(1, 0, 0).transformDirection(o.matrixWorld); o.userData.edge = Math.atan2(v.x, v.z); }
  }
}

const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Shows the cut sides of a wedge and of its neighbours along the same cuts.
function showCuts(d, wg) {
  const phi = wg.userData.phiC;
  const edges = [phi - S / 2, phi + S / 2];
  for (const w of d.wedges) {
    for (const o of w.children) {
      if (o.userData.face && (w === wg || edges.some((e) => angle(o.userData.edge, e) < 0.05))) o.visible = true;
    }
  }
}

// Syrup on top (six sectors), drips down the side, and a pool on the plate.
function buildSyrup(d) {
  const m = M.mat(PM.P.syrup, { roughness: 0.1 });
  const topY = d.topY, topR = d.topR;
  d.syrupMat = m;
  d.syrup = new THREE.Group();
  d.syrup.position.y = topY + 0.004;
  for (let w = 0; w < 6; w++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(topR * 0.74, topR * 0.74, 0.022, 12, 1, false, w * S, S), m);
    s.position.y = 0.012;
    s.userData.phiC = (w + 0.5) * S;
    s.castShadow = true;
    d.syrup.add(s);
  }
  d.syrup.scale.set(0.05, 1, 0.05);
  d.stack.add(d.syrup);
  d.drips = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3;
    // Runs down the side of the top pancake (it would only poke out of a wider one below).
    const len = Math.min(d.topLayer || STEP, 0.08 + (i % 3) * 0.07);
    const g = new THREE.Group();
    g.position.set(Math.sin(a) * (topR - 0.004), topY - 0.045, Math.cos(a) * (topR - 0.004));
    g.rotation.y = a;
    // Six drips for a good pour; the other six only run once it floods.
    g.userData = { byPos: true, phiC: a, at: i % 2 === 0 ? 0.35 + (i % 4) * 0.05 : 1.05 + (i % 5) * 0.08 };
    // A run of syrup down the side, flat against it, with a drop at the end.
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, len, 4, 10), m);
    c.position.y = -len / 2;
    c.scale.set(1, 1, 0.55);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 8), m);
    drop.position.y = -len - 0.01;
    drop.scale.set(1, 1.1, 0.7);
    c.castShadow = drop.castShadow = true;
    g.add(c, drop);
    g.scale.set(1, 0.001, 1);
    d.stack.add(g);
    d.drips.push(g);
  }
  d.puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.01, 48), m);
  d.puddle.position.y = BASE + 0.008;
  d.puddle.receiveShadow = true;
  d.puddle.scale.set(0.8, 1, 0.8);
  d.puddle.visible = false;
  d.stack.add(d.puddle);
}

// t is how much syrup went on: 1 is a good pour; past that it floods the plate.
function setSyrup(d, t) {
  const s = 0.05 + 0.95 * Math.min(1, t * 1.6);
  const deep = 1 + Math.max(0, t - 1) * 2.5;
  d.syrup.scale.set(s, Math.min(4, deep), s);
  for (const g of d.drips) {
    const u = THREE.MathUtils.clamp((t - g.userData.at) / 0.35, 0, 1);
    g.scale.set(1, Math.max(0.001, u), 1);
  }
  const p = THREE.MathUtils.clamp((t - 0.6) / 0.4, 0, 1);
  const flood = Math.max(0, t - 1);
  d.puddle.visible = p > 0;
  const ps = Math.min(1.58, 0.88 + 0.12 * p + flood * 0.9);
  d.puddle.scale.set(ps, 1 + flood * 2, ps);
}

function meltButter(d, t) {
  const b = 1 / SERVE_S;
  d.butter.scale.set(b * (1 + 0.35 * t), b * (1 - 0.6 * t), b * (1 + 0.35 * t));
}

function placeBerry(d, w, berry) {
  const phi = (w + 0.5) * S;
  berry.position.set(Math.sin(phi) * 0.36, d.topY + 0.03, Math.cos(phi) * 0.36);
  berry.rotation.y = w * 1.3;
  berry.userData.byPos = true;
  berry.userData.phiC = phi;
}

function newServe(k) {
  const serve = new THREE.Group();
  const plate = M.plate(1.05);
  const stack = new THREE.Group();
  serve.add(plate, stack);
  k.stage.add(serve);
  return { serve, plate, stack };
}

function setTable(d) {
  d.knife = PM.knife();
  d.knife.position.set(1.98, 0, 0.2);
  d.fork = PM.fork();
  d.fork.position.set(-1.98, 0, 0.2);
  d.k.stage.add(d.knife, d.fork);
}

// The pan hisses, and smokes once the pancakes go past done.
function sizzle(d, dt, level) {
  for (const pk of d.pks) {
    if (pk.parent !== d.panG || !pk.visible || Math.random() > dt * 2.2) continue;
    const w = pk.getWorldPosition(V(0, 0, 0));
    d.k.puff(V(w.x, 0.3, w.z), 0.7, 0.45);
  }
}

// Up, over and back down on its other side.
async function flip(d, pk) {
  const { k } = d, u = pk.userData;
  u.flipped = true;
  PM.relink(pk);
  const home = pk.position.clone();
  k.fly(pk, home, 720, 1.1);
  await k.tween(720, (e) => {
    u.body.rotation.x = -Math.PI * e;
    if (e > 0.5) u.bubbles.visible = false;
  });
  const w = pk.getWorldPosition(V(0, 0, 0));
  for (let i = 0; i < 4; i++) k.puff(V(w.x, 0.3, w.z), 0.8, 0.55);
  const s = pk.scale.clone();
  await k.tween(260, (e) => pk.scale.set(s.x * (1 + 0.08 * Math.sin(Math.PI * e)), s.y * (1 - 0.25 * Math.sin(Math.PI * e)), s.z * (1 + 0.08 * Math.sin(Math.PI * e))));
}

export const pancakes = {
  id: 'pancakes',
  name: 'Pancakes',
  blurb: 'Flip them, stack them, pour on the syrup',
  color: '#A8601F',
  piece: 'bite',
  ready: 'Pancakes are ready',
  wrapHint: 'Under the cloche, with a bow',
  openHint: 'Tap the cloche to lift it',

  setup(k) {
    const d = { k, pks: [], berries: [], stacked: 0 };
    d.pivot = new THREE.Group();
    d.bowl = M.bowl();
    d.bowl.position.set(1.1, -0.62, 0);
    d.mix = PM.batterMix();
    d.bowl.add(d.mix);
    d.pivot.add(d.bowl);
    placeBowl(d, BOWL, BOWL_S);
    setLevel(d, -0.05);
    k.stage.add(d.pivot);
    return d;
  },

  steps: [
    {
      title: 'Make the batter',
      hint: 'Add flour, milk and eggs, then stir in circles',
      start(d, ui) {
        d.amt = { flour: 0, milk: 0, egg: 0, berry: 0, choc: 0 };
        d.stir = 0;
        d.mixed = false;
        this.lastAngle = null;
        this.meter = null;
        this.label = null;
        d.whisk = PM.whisk();
        d.whisk.scale.setScalar(0.001);
        d.k.stage.add(d.whisk);
        this.placeWhisk(d, -Math.PI / 4);
        pop(d.k, d.whisk, 1.2, 450);
        this.apply(d, ui);
        ui.choices([
          { id: 'flour', name: 'Flour', swatch: '#F4EEE2' },
          { id: 'milk', name: 'Milk', swatch: '#FFFFFF' },
          { id: 'egg', name: 'Egg', swatch: '#F3AE2A' },
          { id: 'berry', name: 'Blueberries', swatch: '#3A3D74', make: (s) => TOPPINGS.blueberry.make(s) },
          { id: 'choc', name: 'Choc chips', swatch: '#4A2A18', make: (s) => TOPPINGS.choc.make(s) }
        ], (id) => this.add(d, id, ui));
      },
      // Each tap puts a scoop, a splash, an egg or a handful in. New things need stirring in again.
      add(d, id, ui) {
        if (d.mixed) return;
        const a = d.amt;
        if (ADD[id]) {
          a[id] += ADD[id];
          this.show(d, id, ui);
        } else {
          a[id]++;
          const { mixins } = d.mix.userData;
          for (let i = 0; i < 3 && mixins.children.length < 60; i++) {
            const m = PM.mixin(id);
            mixins.add(m);
            pop(d.k, m, m.scale.x, 300);
          }
        }
        if (id === 'egg') {
          const y = d.mix.userData.yolks[Math.min(5, Math.round(a.egg / ADD.egg) - 1)];
          if (y) y.visible = true;
        }
        d.stir = Math.max(0, d.stir - 0.3);
        const p = BOWL.clone().add(V(0, 0.9, 0));
        d.k.puff(p, 0.6, 0.35, id === 'flour' ? 0xFFFFFF : 0xFFF8EC);
        this.apply(d, ui);
      },
      show(d, id, ui) {
        const names = { flour: 'Flour', milk: 'Milk', egg: 'Eggs' };
        if (this.label !== id) { this.meter = ui.amount({ label: names[id], ideal: IDEAL[id] }); this.label = id; }
        this.meter.set(d.amt[id]);
      },
      placeWhisk(d, a) {
        const r = 0.55;
        d.whisk.position.set(BOWL.x + Math.cos(a) * r, 0.42, BOWL.z + Math.sin(a) * r);
        d.whisk.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.6); return Math.atan2(p.z - BOWL.z, p.x - BOWL.x); },
      // How thick the batter is: flour over milk. About 1 is right.
      ratio(d) { return d.amt.milk > 0 ? d.amt.flour / d.amt.milk : (d.amt.flour > 0 ? 9 : 1); },
      apply(d, ui) {
        const t = Math.min(1, d.stir), a = d.amt;
        ui.progress(t);
        const { pool, flour, yolks, lumps, mixins } = d.mix.userData;
        const vol = a.flour * 0.6 + a.milk + a.egg * 0.35;
        const y = 0.13 + 0.26 * Math.min(1.25, vol / 1.3);
        pool.visible = vol > 0.01;
        pool.position.y = y;
        pool.scale.setScalar(PM.innerR(y) - 0.02);
        // Milk turns to batter as it is stirred; thin batter stays pale, thick batter goes creamy.
        const r = this.ratio(d);
        const thick = clamp((r - 0.4) / 1.4);
        const c = new THREE.Color(PM.P.milk).lerp(new THREE.Color(PM.P.batter), t * (0.35 + 0.75 * thick));
        if (!a.milk) c.setHex(PM.P.flour);
        pool.material.color.copy(c);
        const fl = a.flour * (1 - t);
        flour.scale.set(Math.max(0.001, Math.min(1.4, fl * 1.6)), Math.max(0.001, Math.min(0.8, fl * 0.9)), Math.max(0.001, Math.min(1.4, fl * 1.6)));
        flour.position.y = y;
        yolks.forEach((k) => {
          if (!k.visible) return;
          const s = Math.max(0.001, 1 - t * 1.6);
          k.scale.set(s, 0.6 * s, s);
          k.position.set(k.userData.home.x * (1 - t * 0.5), y, k.userData.home.z * (1 - t * 0.5));
        });
        // Lumps of flour: they stir out of good batter, but too much flour leaves them in.
        const stay = r > 1.7 ? clamp((r - 1.7) / 1.2, 0.35, 0.9) : 0;
        lumps.children.forEach((m, i) => {
          const s = a.flour ? Math.max(stay, 1 - t * 1.3 + (i % 6) * 0.03) : 0;
          m.scale.setScalar(Math.max(0.001, m.userData.s * Math.min(1, s)));
          m.position.y = y + 0.01;
        });
        mixins.position.y = y + 0.01;
        if (t >= 1 && !d.mixed) this.finish(d, ui);
      },
      // What the batter turned out like, for the pancakes later.
      finish(d, ui) {
        d.mixed = true;
        const r = this.ratio(d), a = d.amt;
        d.batter = r < 0.58 ? 'runny' : r > 1.7 ? 'thick' : 'ok';
        if (d.batter === 'runny') ui.flaw('Runny batter: thin, flat pancakes');
        if (d.batter === 'thick') ui.flaw('Thick batter: lumpy pancakes');
        if (a.egg < IDEAL.egg[0]) ui.flaw('No egg: crumbly pancakes');
        else if (a.egg > IDEAL.egg[1]) ui.flaw('Lots of egg: a bit rubbery');
        ui.choicesDone();
        ui.next();
      },
      down(d, e) { this.lastAngle = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.lastAngle == null || d.mixed) return;
        const a = this.angleAt(d, e);
        let da = a - this.lastAngle;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.lastAngle = a;
        d.whiskA = a;
        this.placeWhisk(d, a);
        if (!d.amt.flour || !d.amt.milk) { ui.hint('Add some flour and milk first'); return; }
        d.mix.userData.pool.rotation.z -= da;
        d.mix.userData.lumps.rotation.y -= da;
        d.mix.userData.mixins.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      up() { this.lastAngle = null; },
      // The right amounts go in (keeping any berries or chips), then it is whisked smooth.
      async skip(d, ui) {
        if (d.mixed) return;
        for (const id of ['flour', 'milk', 'egg']) {
          const want = { flour: 0.6, milk: 0.6, egg: 0.6 }[id];
          while (d.amt[id] + 1e-6 < want) { this.add(d, id, ui); await wait(90); }
        }
        if (d.amt.flour > 0.75) d.amt.flour = 0.6;
        if (d.amt.milk > 0.75) d.amt.milk = 0.6;
        if (d.amt.egg > 0.62) d.amt.egg = 0.6;
        const from = d.stir;
        let a = d.whiskA ?? -Math.PI / 4;
        await d.k.tween(1100, (e) => {
          if (d.mixed) return;
          d.stir = from + (1 - from) * e;
          a += 0.16;
          this.placeWhisk(d, a);
          d.mix.userData.pool.rotation.z -= 0.16;
          d.mix.userData.lumps.rotation.y -= 0.16;
          this.apply(d, ui);
        }, ease.linear);
      }
    },
    {
      title: 'Pour the batter',
      hint: 'Hold to pour, let go to stop. Three pancakes',
      hintTilt: 'Tip the phone to pour, or hold. Three pancakes',
      async start(d, ui) {
        const { k } = d;
        this.held = false;
        this.tipped = 0;
        this.auto = false;
        this.m = 0;
        this.done = false;
        this.was = false;
        d.cur = 0;
        this.level0 = d.mix.userData.pool.position.y;
        k.fly(d.whisk, V(4.6, 0.4, -0.5), 550, 0.8).then(() => { d.whisk.visible = false; });
        // The bowl shrinks and steps aside; the pan arrives.
        const p0 = d.pivot.position.clone();
        const restPivot = V(REST.x - 1.1 * SMALL, 0.62 * SMALL, REST.z);
        d.restPivot = restPivot;
        k.tween(650, (e) => {
          const s = BOWL_S + (SMALL - BOWL_S) * e;
          d.pivot.scale.setScalar(s);
          d.pivot.position.lerpVectors(p0, restPivot, e);
          d.pivot.position.y += Math.sin(Math.PI * e) * 0.5;
        });
        d.panG = new THREE.Group();
        d.panG.position.copy(PAN);
        d.pan = PM.pan();
        d.pan.rotation.y = -Math.PI / 4;
        d.panG.add(d.pan);
        d.panG.scale.setScalar(0.001);
        k.stage.add(d.panG);
        const a = d.amt;
        const bits = d.batter === 'thick' ? 10 : 0;
        for (let i = 0; i < 3; i++) {
          const pk = PM.pancake();
          pk.position.set(SPOTS[i].x, 0.062, SPOTS[i].z);
          pk.visible = false;
          // What went in the bowl ends up in every pancake.
          if (a.berry) PM.addBits(pk, 'berry', Math.min(14, a.berry * 2));
          if (a.choc) PM.addBits(pk, 'choc', Math.min(18, a.choc * 3));
          if (bits) PM.addBits(pk, 'lump', bits);
          if (a.egg > IDEAL.egg[1]) pk.userData.mats.bot.emissive.setHex(0x2A1800);
          d.panG.add(pk);
          d.pks.push(pk);
        }
        d.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 10), M.mat(d.batter === 'runny' ? 0xF4E8C8 : PM.P.batter, { roughness: 0.3 }));
        d.stream.visible = false;
        k.stage.add(d.stream);
        await pop(k, d.panG, 1, 550);
        this.meter = ui.amount({ label: 'Pancake 1', ideal: POUR });
        k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      // A pancake's size follows the batter poured and how runny it is.
      size(d, pk) {
        const u = pk.userData, f = u.fill;
        let rf = Math.max(0.25, Math.sqrt(f / 0.6)), hf = 0.55 + 0.45 * Math.min(1, f / 0.6);
        if (f > POUR[1]) hf *= 1 + (f - POUR[1]) * 1.4;
        if (d.batter === 'runny') { rf *= 1.22; hf *= 0.6; }
        if (d.batter === 'thick') { rf *= 0.86; hf *= 1.3; }
        u.rf = rf; u.hf = hf;
        pk.scale.set(rf, hf, rf);
      },
      pourTick(d, ui, dt) {
        const pk = d.pks[Math.min(d.cur, 2)], u = pk.userData;
        const on = (this.held || this.tipped > 0.35 || (this.auto && u.fill < 0.6)) && d.cur < 3;
        this.m += ((on ? 1 : 0) - this.m) * Math.min(1, dt * 7);
        const at = spotWorld(Math.min(d.cur, 2)).add(V(0.12, 0.8, 0.02));
        const m = this.m;
        d.pivot.position.lerpVectors(d.restPivot, at, m);
        d.pivot.position.y += Math.sin(Math.PI * m) * 0.25;
        d.pivot.rotation.z = m * 1.15;
        const pouring = on && m > 0.85;
        d.stream.visible = pouring;
        if (pouring) {
          pk.visible = true;
          u.fill += dt * 0.55;
          this.size(d, pk);
          this.meter.set(u.fill);
          ui.progress((d.cur + Math.min(1, u.fill / 0.6)) / 3);
          // The bowl empties as it pours (what is left never quite runs out).
          const { pool } = d.mix.userData, used = 1 - Math.exp(-(d.cur * 0.6 + u.fill) / 1.4);
          pool.position.y = this.level0 - (this.level0 - 0.15) * used;
          pool.scale.setScalar(PM.innerR(pool.position.y) - 0.02);
          d.mix.userData.mixins.position.y = pool.position.y + 0.01;
          d.mix.userData.lumps.position.y = pool.position.y - this.level0;
          const lip = d.pivot.position.clone();
          const to = spotWorld(d.cur).add(V(0, 0.08 + H * u.hf, 0));
          const dir = to.clone().sub(lip);
          d.stream.position.copy(lip).addScaledVector(dir, 0.5);
          d.stream.scale.set(1, dir.length(), 1);
          d.stream.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
          this.was = true;
        }
        // Letting go finishes this pancake; the next press pours the next one.
        if (!on && this.was && d.cur < 3) {
          this.was = false;
          if (u.fill > 0.05) {
            d.k.puff(spotWorld(d.cur).setY(0.3), 0.6, 0.6);
            d.cur++;
            if (d.cur < 3) {
              this.meter = ui.amount({ label: `Pancake ${d.cur + 1}`, ideal: POUR });
              ui.hint(`Pancake ${d.cur + 1} of 3`);
            }
          }
        }
        if (d.cur >= 3 && !this.done && this.m < 0.05) {
          this.done = true;
          d.pivot.rotation.z = 0;
          d.stream.visible = false;
          d.k.tickers.delete(this.tick);
          if (d.pks.some((p) => p.userData.fill > POUR[1])) {
            ui.flaw('Too much batter: raw in the middle');
            d.pks.forEach((p) => { p.userData.blob = p.userData.fill > POUR[1]; });
          }
          if (d.pks.some((p) => p.userData.fill < POUR[0])) ui.flaw('Not much batter: tiny pancakes');
          ui.next();
        }
      },
      down() { this.held = true; },
      up() { this.held = false; },
      // Tipping the phone any way tips the bowl.
      tilt(d, t) { this.tipped = Math.hypot(t.x, t.y); },
      async skip() { this.held = false; this.auto = true; },
      end() { this.held = false; this.tipped = 0; this.auto = false; }
    },
    {
      title: 'Cook, then flip',
      hint: 'Wait for bubbles, then flick up to flip',
      hintTilt: 'Wait for bubbles, then flick up or shake the pan',
      start(d, ui) {
        this.swipe = null;
        this.flipping = false;
        const h = d.heat1 = ui.heat({
          food: 'underside', ruinTitle: 'The pancakes are burnt', kind: 'burn', ruin: 'burnt', cookS: 5, goodS: 3.5, overS: 2.5, objects: d.pks, action: 'Flip them',
          // Only the side on the pan darkens.
          look: (t) => d.pks.forEach((pk) => { PM.relink(pk); pk.userData.burn1 = t; pk.userData.char = clamp((t - 0.6) / 0.4) * 0.9; PM.cookPancake(pk); })
        });
        d.k.tickers.add(this.tick = (dt) => {
          if (h.level < 1) for (const pk of d.pks) { pk.userData.cook = h.level; PM.cookPancake(pk); }
          sizzle(d, dt, h.level);
        });
        h.done.then((how) => { if (how === 'over') ui.flaw('Cooked a bit long: dark and crisp'); this.flipAll(d, ui); });
      },
      async flipAll(d, ui) {
        if (this.flipping) return;
        this.flipping = true;
        d.k.tickers.delete(this.tick);
        await Promise.all(d.pks.map(async (pk, i) => { await wait(i * 180); await flip(d, pk); }));
        ui.next();
      },
      // Too soon and the soft batter tears; nearly set, it just is not ready yet.
      tryFlip(d, ui) {
        const h = d.heat1;
        if (this.flipping || !h || h.state === 'off' || h.state === 'ruined') return;
        if (h.level < 0.7) {
          h.stop();
          ui.flaw('Flipped too soon: torn pancakes');
          ui.hint('Too soon. They tore');
          d.pks.forEach((pk) => PM.tear(pk));
          this.flipAll(d, ui);
        } else h.takeOff();
      },
      down(d, e) { this.swipe = { x: e.clientX, y: e.clientY }; },
      up(d, e, ui) {
        const s = this.swipe;
        this.swipe = null;
        if (s && s.y - e.clientY > 60) this.tryFlip(d, ui);
      },
      flick(d, v, ui) { if (v.vy < 0 && -v.vy > Math.abs(v.vx)) this.tryFlip(d, ui); },
      shake(d, strength, ui) {
        const p0 = d.panG.position.clone();
        d.k.tween(260, (e) => { d.panG.position.set(p0.x, p0.y + Math.sin(Math.PI * e) * 0.12, p0.z - Math.sin(Math.PI * e) * 0.15); }).then(() => d.panG.position.copy(p0));
        this.tryFlip(d, ui);
      },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Cook the other side',
      hint: 'Tap the pan to take them off when golden',
      async start(d, ui) {
        const { k } = d;
        this.off = false;
        k.fly(d.pivot, V(5, 0.4, 2.2), 600, 0.4).then(() => { d.pivot.visible = false; });
        const p0 = d.panG.position.clone();
        k.tween(600, (e) => d.panG.position.lerpVectors(p0, PAN_BACK, e));
        Object.assign(d, newServe(k));
        d.serve.position.copy(PLATE);
        d.serve.scale.setScalar(0.001);
        pop(k, d.serve, 1, 520);
        const h = d.heat2 = ui.heat({
          food: 'other side', ruinTitle: 'The pancakes are burnt', kind: 'burn', ruin: 'burnt', cookS: 4, goodS: 3.5, overS: 2.5, objects: d.pks, action: 'Take them off',
          look: (t) => d.pks.forEach((pk) => { PM.relink(pk); pk.userData.burn2 = t; pk.userData.char = clamp((t - 0.6) / 0.4) * 0.9; PM.cookPancake(pk); })
        });
        k.tickers.add(this.tick = (dt) => {
          if (h.level < 1) for (const pk of d.pks) { pk.userData.cook2 = h.level; PM.cookPancake(pk); }
          sizzle(d, dt, h.level);
        });
        h.done.then((how) => { if (how === 'over') ui.flaw('Cooked a bit long: dark and crisp'); this.stack(d, ui); });
      },
      // Onto the plate, one on top of the other.
      async stack(d, ui) {
        if (this.off) return;
        this.off = true;
        const { k } = d;
        k.tickers.delete(this.tick);
        let y = BASE;
        for (const pk of d.pks) {
          const u = pk.userData;
          PM.relink(pk);
          u.stacked = true;
          u.at = y;
          y += STEP * u.hf;
        }
        const last = d.pks[2].userData;
        d.topY = last.at + H * last.hf;
        d.topLayer = H * last.hf * 0.85;
        d.topR = R * last.rf;
        for (const pk of d.pks) {
          const u = pk.userData;
          k.stage.attach(pk);
          await k.fly(pk, PLATE.clone().add(V(0, u.at, 0)), 480, 0.9);
          d.stack.attach(pk);
          // A pancake poured too thick shows its wet middle once it is off the heat.
          if (u.blob) PM.showRaw(pk);
          const s = pk.scale.clone();
          k.tween(240, (e) => pk.scale.set(s.x * (1 + 0.06 * Math.sin(Math.PI * e)), s.y * (1 - 0.2 * Math.sin(Math.PI * e)), s.z * (1 + 0.06 * Math.sin(Math.PI * e))));
          ui.progress(1);
        }
        ui.next();
      },
      down(d, e, ui) { if (d.heat2) d.heat2.takeOff(); },
      flick(d, v, ui) { if (d.heat2) d.heat2.takeOff(); },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Butter and syrup',
      hint: 'Tap to add the butter',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'wait';
        this.held = false;
        this.tipped = 0;
        this.two = false;
        this.pour = 0;
        this.auto = false;
        this.finished = false;
        k.fly(d.panG, V(-5.5, 0, -2.5), 650, 0.4).then(() => { d.panG.visible = false; });
        const p0 = d.serve.position.clone();
        k.tween(700, (e) => {
          d.serve.position.lerpVectors(p0, SERVE, e);
          d.serve.scale.setScalar(1 + (SERVE_S - 1) * e);
        });
        buildSyrup(d);
        d.saucer = M.plate(0.36);
        d.saucer.position.copy(BUTTER);
        d.butter = PM.butter();
        d.butter.position.set(BUTTER.x, 0.12, BUTTER.z);
        d.butter.rotation.y = 0.4;
        d.jug = PM.jug();
        d.jug.position.copy(JUG);
        for (const o of [d.saucer, d.butter, d.jug]) { o.scale.setScalar(0.001); k.stage.add(o); }
        await wait(350);
        pop(k, d.saucer);
        pop(k, d.butter);
        await pop(k, d.jug, 1, 450);
        this.phase = 'butter';
        k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      async butterOn(d, ui) {
        const { k } = d;
        this.phase = 'moving';
        const top = d.serve.localToWorld(V(0, d.topY + 0.04, 0));
        k.tween(500, (e) => { d.butter.rotation.y = 0.4 + 0.8 * e; });
        await k.fly(d.butter, top, 500, 0.8);
        d.stack.attach(d.butter);
        k.tween(260, (e) => meltButter(d, 0.15 * Math.sin(Math.PI * e)));
        shrink(k, d.saucer, 350);
        ui.hint('Twist two fingers, or tap, to open the syrup');
        this.phase = 'cap';
        this.turn = 0;
      },
      // Unscrew the cap: two-finger twist turns it; once it is loose it pops off.
      twist(d, da, ui) {
        if (this.phase !== 'cap') return;
        const cap = d.jug.userData.cap;
        cap.rotation.y -= da * 1.5;
        this.turn += Math.abs(da);
        cap.position.y = 0.97 + Math.min(1, this.turn / 3) * 0.05;
        if (this.turn >= 3) this.capOff(d, ui);
      },
      twoDown() { this.two = true; this.capTap = false; },
      twoUp() { this.two = false; },
      async capOff(d, ui) {
        if (this.phase !== 'cap') return;
        this.phase = 'opening';
        const cap = d.jug.userData.cap, r0 = cap.rotation.y, y0 = cap.position.y;
        await d.k.tween(380, (e) => { cap.rotation.y = r0 - 6 * e; cap.position.y = y0 + 0.08 * e; });
        d.k.stage.attach(cap);
        await d.k.fly(cap, d.jug.position.clone().add(V(0.7, 0.03, 0.5)), 420, 0.5);
        ui.hint(ui.tilting ? 'Pick a syrup and tip the phone to pour. Done when it looks right' : 'Pick a syrup and hold to pour. Done when it looks right');
        this.meter = ui.amount({ label: 'Syrup', ideal: SYRUP });
        ui.choices([
          { id: 'maple', name: 'Maple', swatch: '#A35E1C' },
          { id: 'honey', name: 'Honey', swatch: '#E0A22A' },
          { id: 'choc', name: 'Chocolate', swatch: '#4A2414' },
          { id: 'done', name: 'Done', swatch: '#A9D18E' }
        ], (id) => {
          if (id === 'done') return this.finish(d, ui);
          d.syrupKind = id;
          d.syrupMat.color.setHex(SYRUPS[id]);
          d.stream.material.color.setHex(SYRUPS[id]);
        });
        this.phase = 'syrup';
      },
      tilt(d, t) { this.tipped = Math.hypot(t.x, t.y); },
      pourTick(d, ui, dt) {
        const j = d.jug;
        const on = this.held || (this.tipped || 0) > 0.35 || (this.auto && this.pour < 0.55);
        const target = on && this.phase === 'syrup' && !this.finished ? 1 : 0;
        j.userData.tilt = (j.userData.tilt || 0) + (target - (j.userData.tilt || 0)) * Math.min(1, dt * 7);
        const t = j.userData.tilt;
        j.position.set(JUG.x + (0.88 - JUG.x) * t, 1.45 * t, JUG.z + (SERVE.z - JUG.z) * t);
        j.rotation.z = 2.05 * t;
        if (this.phase === 'syrup' || this.phase === 'done') d.butterMelt = Math.min(1, (d.butterMelt || 0) + dt / 9);
        if (d.butter.parent === d.stack) meltButter(d, 0.15 + 0.5 * (d.butterMelt || 0));
        // Never stops by itself: pour on and it floods the plate.
        const pouring = on && t > 0.8 && this.phase === 'syrup';
        d.stream.visible = pouring;
        if (pouring) {
          this.pour += dt / 3.2;
          setSyrup(d, this.pour / 0.55);
          this.meter.set(this.pour);
          ui.progress(Math.min(1, this.pour / 0.55));
          const tip = j.localToWorld(V(0, 0.98, 0));
          const to = d.serve.localToWorld(V(0, d.topY + 0.02, 0));
          const dir = to.clone().sub(tip);
          d.stream.material.color.copy(d.syrupMat.color);
          d.stream.position.copy(tip).addScaledVector(dir, 0.5);
          d.stream.scale.set(0.7, dir.length(), 0.7);
          d.stream.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
        }
        if (this.auto && this.pour >= 0.55 && t < 0.1) this.finish(d, ui);
      },
      async finish(d, ui) {
        if (this.finished || this.phase !== 'syrup') return;
        this.finished = true;
        this.held = false;
        this.auto = false;
        this.phase = 'done';
        d.stream.visible = false;
        const v = this.meter.verdict();
        if (v === 'much') ui.flaw('Drowned in syrup: soggy pancakes');
        if (v === 'little') ui.flaw(this.pour < 0.05 ? 'No syrup: a bit dry' : 'Not much syrup: a bit dry');
        ui.choicesDone();
        await wait(400);
        await d.k.fly(d.jug, V(4.6, 0, -1.4), 500, 0.3);
        d.jug.visible = false;
        if (d.jug.userData.cap.parent !== d.jug) shrink(d.k, d.jug.userData.cap, 300);
        ui.next();
      },
      down(d, e, ui) {
        if (this.phase === 'butter') this.butterOn(d, ui);
        else if (this.phase === 'cap') this.capTap = true;
        else if (this.phase === 'syrup') this.held = true;
      },
      // A plain tap opens the cap too; when a second finger lands, up() comes first, so wait a tick.
      up(d, e, ui) {
        this.held = false;
        if (this.phase === 'cap' && this.capTap) {
          this.capTap = false;
          setTimeout(() => { if (!this.two) this.capOff(d, ui); }, 0);
        }
      },
      async skip(d, ui) {
        while (this.phase === 'wait') await wait(100);
        if (this.phase === 'butter') await this.butterOn(d, ui);
        if (this.phase === 'cap') {
          const cap = d.jug.userData.cap;
          await d.k.tween(500, () => { cap.rotation.y -= 0.25; });
          await this.capOff(d, ui);
        }
        while (this.phase === 'opening') await wait(100);
        if (this.pour < 0.4) this.auto = true;
        else this.finish(d, ui);
      },
      end(d) { this.held = false; this.tipped = 0; this.two = false; this.auto = false; d.stream.visible = false; if (this.tick) d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Add toppings',
      hint: 'Pick a topping, tap the pancakes for more. Done when it looks good',
      async start(d, ui) {
        this.n = 0;
        this.sel = null;
        this.finished = false;
        this.slid = false;
        d.tops = [];
        this.meter = ui.amount({ label: 'Toppings', ideal: TOPS });
        ui.choices([
          ...['strawberry', 'blueberry', 'banana', 'choc', 'whip'].map((id) => ({ id, name: TOPPINGS[id].name, swatch: TOPPINGS[id].swatch, make: (s) => TOPPINGS[id].make(s) })),
          { id: 'done', name: 'Done', swatch: '#A9D18E' }
        ], (id) => {
          if (id === 'done') return this.finish(d, ui);
          this.sel = id;
          this.add(d, ui);
        });
      },
      // One portion on top of the stack; past a sensible pile, new ones roll off onto the plate.
      async add(d, ui, at) {
        if (this.finished || !this.sel) return;
        const { k } = d;
        const piece = TOPPINGS[this.sel].make(Math.floor(Math.random() * 1000));
        let x, z;
        if (at) { x = at.x; z = at.z; }
        else { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * d.topR * 0.7; x = Math.sin(a) * r; z = Math.cos(a) * r; }
        const rr = Math.hypot(x, z), max = d.topR * 0.78;
        if (rr > max) { x *= max / rr; z *= max / rr; }
        const near = d.tops.filter((t) => Math.hypot(t.position.x - x, t.position.z - z) < 0.16).length;
        let y = d.topY + 0.02 + Math.min(near, 4) * 0.05;
        this.n++;
        this.meter.set(this.n * 0.08);
        const over = this.meter.verdict() === 'much';
        piece.rotation.y = Math.random() * Math.PI * 2;
        const local = V(x, y, z);
        d.stack.add(piece);
        piece.position.copy(local);
        const to = d.serve.localToWorld(local.clone());
        k.stage.attach(piece);
        piece.position.copy(to).add(V(0, 1.2, 0));
        await k.fly(piece, to, 420, 0.4);
        d.stack.attach(piece);
        piece.userData.byPos = true;
        if (over) {
          // Too much on top: it slides down the side and lands on the plate.
          if (!this.slid) { this.slid = true; ui.flaw('Piled too high: toppings slid off'); ui.hint('Too much on top. It is sliding off'); }
          const a = Math.atan2(x, z) + (Math.random() - 0.5) * 0.6, r = d.topR + 0.12 + Math.random() * 0.12;
          const end = V(Math.sin(a) * r, BASE + 0.02, Math.cos(a) * r);
          const from = piece.position.clone();
          await k.tween(520, (e) => { piece.position.lerpVectors(from, end, e); piece.position.y += Math.sin(Math.PI * e) * 0.1; piece.rotation.z = e * 1.4; }, ease.inOut);
        } else d.tops.push(piece);
        piece.userData.phiC = Math.atan2(piece.position.x, piece.position.z);
        ui.progress(Math.min(1, this.n / 6));
      },
      down(d, e, ui) {
        if (!this.sel) return ui.hint('Pick a topping first');
        const p = d.serve.worldToLocal(d.k.point(e, d.serve.localToWorld(V(0, d.topY, 0)).y));
        this.add(d, ui, p);
      },
      shake(d, strength, ui) { if (this.sel) for (let i = 0; i < 2; i++) this.add(d, ui); },
      async finish(d, ui) {
        if (this.finished) return;
        this.finished = true;
        ui.choicesDone();
        this.meter.done();
        await wait(700);
        ui.next();
      },
      async skip(d, ui) {
        const want = ['strawberry', 'blueberry', 'strawberry', 'blueberry', 'strawberry', 'blueberry'];
        for (let i = this.n; i < 6 && !this.finished; i++) { this.sel = want[i]; this.add(d, ui); await wait(140); }
        await wait(450);
        this.finish(d, ui);
      }
    }
  ],

  // The table once cooking is done: knife and fork, the stack cut into wedges, a little steam.
  async serve(d) {
    makeWedges(d);
    setTable(d);
    d.knife.scale.setScalar(0.001);
    d.fork.scale.setScalar(0.001);
    pop(d.k, d.fork);
    await pop(d.k, d.knife);
    this.steam(d);
  },

  steam(d) {
    d.ticker = (dt) => {
      if (Math.random() < dt * 2.5) d.k.puff(d.serve.localToWorld(V(0, d.topY + 0.1, 0)), 0.9, 0.7);
    };
    d.k.tickers.add(d.ticker);
  },

  // Everything cooked and on the table at once, for someone opening a gift.
  setupServed(k) {
    const d = { k, pks: [], berries: [], topY: TOPY, topR: R };
    Object.assign(d, newServe(k));
    d.serve.position.copy(SERVE);
    d.serve.scale.setScalar(SERVE_S);
    for (let i = 0; i < 3; i++) {
      const pk = PM.pancake();
      PM.finishPancake(pk);
      pk.userData.stacked = true;
      pk.position.set(0, BASE + STEP * i, 0);
      d.stack.add(pk);
      d.pks.push(pk);
    }
    d.butter = PM.butter();
    d.butter.position.set(0, TOPY + 0.03, 0);
    d.butter.rotation.y = 1.2;
    d.stack.add(d.butter);
    d.butterMelt = 0.6;
    meltButter(d, 0.15 + 0.5 * d.butterMelt);
    buildSyrup(d);
    setSyrup(d, 1);
    for (let w = 0; w < 6; w++) {
      const b = w % 2 ? PM.blueberry() : PM.strawberry();
      placeBerry(d, w, b);
      d.stack.add(b);
      d.berries.push(b);
    }
    makeWedges(d);
    setTable(d);
    return d;
  },

  // A silver cloche comes down over the plate, with a red bow on top.
  async wrap(d, instant = false) {
    if (d.ticker) d.k.tickers.delete(d.ticker);
    d.cloche = d.cloche || PM.cloche();
    const c = d.cloche, bow = c.userData.bow;
    c.visible = true;
    c.rotation.set(0, 0, 0);
    d.k.stage.add(c);
    const at = V(SERVE.x, 0, SERVE.z);
    if (instant) {
      c.position.copy(at);
      bow.scale.setScalar(1);
      return;
    }
    bow.scale.setScalar(0.001);
    c.position.set(at.x, 3.4, at.z - 0.6);
    await d.k.tween(650, (e) => c.position.set(at.x, 3.4 * (1 - e), at.z - 0.6 * (1 - e)), ease.out);
    await d.k.tween(160, (e) => c.scale.set(1 + 0.03 * Math.sin(Math.PI * e), 1 - 0.05 * Math.sin(Math.PI * e), 1 + 0.03 * Math.sin(Math.PI * e)));
    await pop(d.k, bow, 1, 450);
  },

  async unwrap(d) {
    const { k } = d, c = d.cloche, bow = c.userData.bow;
    await k.tween(350, (e) => bow.scale.setScalar(Math.max(0.001, 1 - e)));
    bow.visible = false;
    for (let i = 0; i < 12; i++) k.puff(d.serve.localToWorld(V(0, d.topY, 0)), 1.6, 1.1);
    const p0 = c.position.clone();
    k.tween(700, (e) => { c.rotation.z = -0.5 * e; });
    await k.tween(700, (e) => { c.position.lerpVectors(p0, V(3.8, 2.4, -1.6), e); c.position.y += Math.sin(Math.PI * e) * 0.8; }, ease.inOut);
    c.visible = false;
    this.steam(d);
  },

  eatables(d) { return (d.wedges || []).filter((x) => x.visible && !x.userData.eaten); },

  // The knife cuts the wedge free, the fork carries it off.
  async bite(d, wg) {
    const { k } = d;
    wg.userData.eaten = true;
    const phi = wg.userData.phiC;
    const dir = wedgeDir(phi);
    const kHome = d.knife.position.clone(), fHome = d.fork.position.clone();
    const kR = d.knife.rotation.y, fR = d.fork.rotation.y;
    // Cut along both edges of the wedge.
    for (const edge of [phi - S / 2, phi + S / 2]) {
      const ed = wedgeDir(edge);
      const above = d.serve.localToWorld(ed.clone().multiplyScalar(d.topR * 0.55).setY(d.topY + 0.45));
      k.tween(220, (e) => { d.knife.rotation.y = kR + (edge - kR) * e; d.knife.rotation.x = 0; });
      await k.fly(d.knife, above, 220, 0.2);
      const low = above.clone().setY(d.serve.localToWorld(V(0, BASE + 0.1, 0)).y);
      await k.fly(d.knife, low, 160, 0, ease.out);
      await k.fly(d.knife, above, 140, 0);
    }
    showCuts(d, wg);
    k.fly(d.knife, kHome, 360, 0.3).then(() => { d.knife.rotation.y = kR; });
    if (d.butter.visible && d.butter.parent) shrink(k, d.butter, 400);
    // Ease the wedge out, then onto the fork and away.
    await k.fly(wg, dir.clone().multiplyScalar(0.22), 260, 0.05);
    const center = d.serve.localToWorld(dir.clone().multiplyScalar(0.5).setY(d.topY * 0.6));
    const forkAt = center.clone().add(V(0, 0.35, 0));
    k.tween(260, (e) => { d.fork.rotation.y = fR + (phi - fR) * e; });
    await k.fly(d.fork, forkAt, 300, 0.4);
    k.stage.attach(wg);
    const off = center.clone().sub(wg.position);
    const lift = center.clone().add(V(0, 0.6, 0));
    k.fly(d.fork, lift.clone().add(V(0, 0.35, 0)), 260, 0);
    await k.fly(wg, lift.clone().sub(off), 260, 0);
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    const s0 = wg.scale.x;
    k.tween(420, (e) => wg.scale.setScalar(s0 * (1 - 0.4 * e)));
    k.fly(d.fork, mouth.clone().add(V(0, 0.35, 0)), 420, 0.3, easeIn);
    await k.fly(wg, mouth.clone().sub(off.clone().multiplyScalar(0.6)), 420, 0.3, easeIn);
    wg.visible = false;
    await k.fly(d.fork, fHome, 380, 0.3);
    d.fork.rotation.y = fR;
  }
};
