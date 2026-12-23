// Birthday cake: put in as much sugar, flour and eggs as you like and stir, fill the tin as full as
// you like, bake it in real time, ice it, shake on sprinkles, then add candles and light them.
// Wrong amounts give a flat or cracked sponge, an overfilled tin spills or overflows in the oven,
// taken out early it sinks, left in it dries out or burns, and too much icing slides off.
// Before eating, blow the candles out and the cake is cut into slices.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as CM from './cake-models.js';
import { R, RF, TOP, K } from './cake-models.js';
import { TOPPINGS } from './extras.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const easeIn = (t) => t * t * t;

const CENTER = V(0, 0, -0.45);     // the cake plate, the mixing bowl and the oven
const ON_PLATE = 0.075;            // plate surface height
const TIN = V(0.35, 0, 0.5);
const BOWL_REST = V(-1.55, 0, -1.85);
const DESSERT = V(1.3, 0, 1.85);
const FORK_HOME = V(2.15, 0.03, 1.85);
const KNIFE_HOME = V(-1.55, 0.03, 1.95);
const TOOL_HOME = V(1.9, 0.6, 1.2);
const SPOTS = [0, 1, 2, 3, 4].map((i) => { const a = Math.PI / 2 + (i * Math.PI * 2) / 5; return V(Math.cos(a) * 0.6, TOP, Math.sin(a) * 0.6); });
const CUT0 = Math.PI / 8;
const SPRINKLE_GOAL = 70;
// Amounts: each tap, and the band that works. Meters run from 0, with 1.25 at the far end.
const ADD = { sugar: 0.15, flour: 0.15, egg: 0.3 };
const IDEAL = { sugar: [0.3, 0.6], flour: [0.45, 0.75], egg: [0.55, 0.95] };
const FILL = [0.45, 0.72];          // batter in the tin
const SPILL = 0.95;                 // past this it overflows in the oven
const ICE = [0.45, 0.85];
const DONE = { id: 'done', name: 'Done', swatch: '#A9D18E' };
const BATTER = new THREE.Color(K.batter), BATTER_CHOC = new THREE.Color(0x8A5532);
const chocSprinkle = M.mat(0x4A2A18, { roughness: 0.5 });

// A world point in cake space (the cake may have been spun on its turntable).
function toLocal(d, p) {
  const th = d.cake ? d.cake.rotation.y : 0, x = p.x - CENTER.x, z = p.z - CENTER.z;
  return { x: x * Math.cos(th) - z * Math.sin(th), z: x * Math.sin(th) + z * Math.cos(th) };
}

// Where the top of the cake is, in world space.
const topY = (d) => CENTER.y + ON_PLATE + (d ? d.top : TOP);
// Height of the iced top at a point in cake space (a domed or sunken top is higher or lower in the middle).
const surf = (d, x, z) => d.top + d.bump * Math.max(0, 1 - (x * x + z * z) / (RF * RF));

// ---------- Shared pieces ----------

function addPlate(d) {
  d.plate = M.plate(1.5);
  d.plate.position.copy(CENTER);
  d.k.stage.add(d.plate);
}

function addIcing(d, full) {
  d.icing = CM.icing(d.top, d.bump);
  d.cake.add(d.icing);
  if (full) {
    const { top, side } = d.icing.userData;
    const col = CM.ICINGS[d.icingCol];
    for (let x = 16; x < 256; x += 28) for (let y = 16; y < 256; y += 28) CM.dab(top.material.map, x + (y % 3) * 4, y, 24, col);
    for (let x = 0; x < 512; x += 30) CM.band(side.material.map, x, 20, col);
  }
}

function addRosettes(d, animate) {
  d.rosettes = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = CM.rosette(i % 2 ? K.cream : CM.ICINGS[d.icingCol].hex);
    const x = Math.cos(a) * (RF - 0.13), z = Math.sin(a) * (RF - 0.13);
    r.position.set(x, surf(d, x, z), z);
    r.rotation.y = -a;
    d.cake.add(r);
    d.rosettes.push(r);
    if (animate) { r.scale.setScalar(0.001); setTimeout(() => pop(d.k, r, 1, 320), i * 45); }
  }
}

function addSprinkle(d, x, z, kind = 'rainbow') {
  const s = CM.sprinkle(d.sprinkles.length);
  if (kind === 'choc') s.material = chocSprinkle;
  s.position.set(x, surf(d, x, z) + 0.022, z);
  d.cake.add(s);
  d.sprinkles.push(s);
  return s;
}

function addCandle(d, i, x = SPOTS[i].x, z = SPOTS[i].z) {
  const c = CM.candle(i, d.k.puffTex);
  c.position.set(x, surf(d, x, z) - 0.05, z);
  d.cake.add(c);
  d.candles[i] = c;
  return c;
}

function addTable(d) {
  d.dessert = M.plate(0.56);
  d.dessert.position.copy(DESSERT);
  d.fork = CM.fork();
  d.fork.position.copy(FORK_HOME);
  d.knife = CM.knife();
  d.knife.position.copy(KNIFE_HOME);
  d.knife.rotation.x = Math.PI / 2;
  d.k.stage.add(d.dessert, d.fork, d.knife);
}

// Flames flicker; markers for candle spots pulse.
function flicker(d) {
  d.k.tickers.add((dt, now) => {
    const flames = d.candles.filter(Boolean).map((c) => c.userData);
    if (d.match) flames.push(d.match.userData);
    flames.forEach((u, i) => {
      const f = u.flame;
      const lit = u.lit || 0;
      f.visible = lit > 0.01;
      if (!f.visible) return;
      const w = 1 + 0.1 * Math.sin(now / 60 + i * 1.7) + 0.06 * Math.sin(now / 23 + i);
      f.scale.set(lit * (2 - w), lit * w, lit * (2 - w));
      f.rotation.z = 0.1 * Math.sin(now / 170 + i * 2.3) + (u.sway || 0);
    });
  });
}

function base(k) {
  const d = { k, candles: [], sprinkles: [], rosettes: [], slices: [], drips: [], lit: false, cut: false, top: TOP, bump: 0, rise: 1, icingCol: 'pink', crumb: K.crumb, iced: true };
  k.cakeDish = d;
  watchSwipes(k);
  return d;
}

// The cake group sits on the plate once it is out of the tin.
function cakeOnPlate(d) {
  d.cake.position.set(CENTER.x, CENTER.y + ON_PLATE, CENTER.z);
}

// ---------- Blowing out and cutting ----------

const wishCard = () => queueMicrotask(() => {
  const t = document.getElementById('stepTitle'), h = document.getElementById('stepHint');
  if (!t || !h) return;
  t.textContent = 'Make a wish';
  h.textContent = 'Tap or swipe to blow out the candles';
});

// A swipe across the table also blows (the runner only hands us taps on the cake).
function watchSwipes(k) {
  if (k.cakeSwipes) return;
  k.cakeSwipes = true;
  let start = null;
  const live = () => { const d = k.cakeDish; return d && d.eating && d.lit && d.cake && d.cake.parent ? d : null; };
  k.canvas.addEventListener('pointerdown', (e) => { start = live() ? { x: e.clientX, y: e.clientY } : null; });
  k.canvas.addEventListener('pointermove', (e) => {
    const d = live();
    if (!start || !d || Math.hypot(e.clientX - start.x, e.clientY - start.y) < 45) return;
    start = null;
    blowAndCut(d).then(() => {
      const t = document.getElementById('stepTitle'), h = document.getElementById('stepHint');
      if (t && t.textContent === 'Make a wish') {
        t.textContent = 'Have some';
        h.textContent = `Tap a slice · ${cake.eatables(d).length} left`;
      }
    });
  });
  k.canvas.addEventListener('pointerup', () => { start = null; });
}

function snuff(d, stagger = 70) {
  d.lit = false;
  const k = d.k;
  const list = d.candles.filter(Boolean).sort((a, b) => a.position.x - b.position.x);
  return Promise.all(list.map(async (c, i) => {
    await wait(i * stagger);
    const u = c.userData, from = u.lit;
    const at = c.localToWorld(V(0, 0.7, 0));
    k.puff(at, 0.05, 0.22);
    k.puff(at, 0.08, 0.3);
    await k.tween(260, (e) => { u.lit = from * (1 - e); u.sway = -0.6 * e; }, ease.out);
    u.lit = 0; u.sway = 0;
  }));
}

function blowAndCut(d) {
  if (d.blowP) return d.blowP;
  d.blowP = (async () => {
    const { k } = d;
    await snuff(d, 60);
    await wait(200);
    // Pull the candles out.
    await Promise.all(d.candles.map(async (c, i) => {
      await wait(i * 50);
      const y0 = c.position.y;
      await k.tween(380, (e) => { c.position.y = y0 + e * 0.9; c.scale.setScalar(Math.max(0.001, 1 - easeIn(e))); });
      c.visible = false;
    }));
    // Four cuts through the middle.
    const kn = d.knife, c = d.cake.position;
    const low = c.y + 0.02, high = c.y + d.top + 0.5;
    for (let j = 0; j < 4; j++) {
      const a = CUT0 + (j * Math.PI) / 4 - d.cake.rotation.y;
      const dir = V(Math.cos(a), 0, Math.sin(a));
      const from = c.clone().addScaledVector(dir, -1.15), to = c.clone().addScaledVector(dir, 0.22);
      const r0 = { x: kn.rotation.x, y: kn.rotation.y };
      k.tween(180, (e) => { kn.rotation.x = r0.x * (1 - e); kn.rotation.y = r0.y + (-a - r0.y) * e; });
      await k.fly(kn, V(from.x, high, from.z), 180, j ? 0.1 : 0.6);
      await k.fly(kn, V(from.x, low, from.z), 100, 0, ease.out);
      await k.fly(kn, V(to.x, low, to.z), 180, 0);
      await k.fly(kn, V(to.x, high, to.z), 90, 0, ease.out);
    }
    const r0 = kn.rotation.y;
    k.tween(400, (e) => { kn.rotation.x = (Math.PI / 2) * e; kn.rotation.y = r0 * (1 - e); });
    k.fly(kn, KNIFE_HOME, 400, 0.4);
    // Swap the whole cake for eight wedges, carrying the sprinkles and rosettes along.
    const { sponge } = d.cake.userData;
    // The slices are what the cook made: the sponge's colour and height, the icing they chose.
    const o = { crumb: d.crumb, icing: CM.ICINGS[d.icingCol].hex, iced: d.iced };
    for (let i = 0; i < 8; i++) {
      const s = CM.slice(CUT0 + (i * Math.PI) / 4, CUT0 + ((i + 1) * Math.PI) / 4, o);
      s.scale.y = d.top / TOP;
      d.cake.add(s);
      d.slices.push(s);
    }
    for (const x of [d.cake.userData.spill, d.cake.userData.crack, ...d.drips]) if (x) x.visible = false;
    d.cake.updateMatrixWorld(true);
    const sliceOf = (o) => {
      let a = Math.atan2(o.position.z, o.position.x) - CUT0;
      a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      return d.slices[Math.min(7, Math.floor(a / (Math.PI / 4)))];
    };
    for (const o of [...d.sprinkles, ...d.rosettes]) sliceOf(o).attach(o);
    sponge.visible = false;
    d.icing.visible = false;
    d.cut = true;
    await k.tween(420, (e) => d.slices.forEach((s) => {
      const m = s.userData.mid, home = s.userData.home || (s.userData.home = s.position.clone());
      s.position.set(home.x + Math.cos(m) * 0.08 * e, 0, home.z + Math.sin(m) * 0.08 * e);
    }), ease.back);
  })();
  return d.blowP;
}

// ---------- The dish ----------

export const cake = {
  id: 'cake',
  name: 'Birthday cake',
  blurb: 'Bake it, ice it, light the candles, make a wish',
  color: '#C2416B',
  piece: 'slice',
  ready: 'Birthday cake is ready',
  wrapHint: 'Into the box, tied with ribbon',
  openHint: 'Tap the box to open it',

  setup(k) {
    const d = base(k);
    d.bowl = M.bowl();
    d.batter = CM.batter();
    d.batter.position.y = 0.06;
    d.bowl.add(d.batter);
    d.spoon = CM.spoon();
    d.bowl.add(d.spoon);
    d.bowl.position.copy(CENTER);
    d.bowl.scale.setScalar(1.45);
    k.stage.add(d.bowl);
    cake.steps[0].spoonAt(d, 0.6);
    flicker(d);
    return d;
  },

  steps: [
    {
      title: 'Mix the batter',
      hint: 'Add sugar, flour and eggs, then stir in circles',
      start(d, ui) {
        d.amt = { sugar: 0, flour: 0, egg: 0, cocoa: 0 };
        d.stir = 0;
        this.lastAngle = null;
        this.done = false;
        this.label = null;
        this.apply(d, ui);
        ui.choices([
          { id: 'sugar', name: 'Sugar', swatch: '#FFFFFF' },
          { id: 'flour', name: 'Flour', swatch: '#F3ECDD' },
          { id: 'egg', name: 'Egg', swatch: '#F2A93B' },
          { id: 'cocoa', name: 'Cocoa', swatch: '#5A321C' }
        ], (id) => this.add(d, id, ui));
      },
      // Every tap drops a spoon of sugar, a scoop of flour, an egg or some cocoa in the bowl.
      add(d, id, ui) {
        if (this.done) return;
        if (ADD[id]) {
          d.amt[id] += ADD[id];
          const names = { sugar: 'Sugar', flour: 'Flour', egg: 'Eggs' };
          if (this.label !== id) { this.meter = ui.amount({ label: names[id], ideal: IDEAL[id] }); this.label = id; }
          this.meter.set(d.amt[id]);
        } else d.amt[id]++;
        const { bits } = d.batter.userData;
        if (bits.children.length < 40) {
          const m = CM.addIn(id);
          const a = Math.random() * Math.PI * 2, r = 0.1 + Math.random() * 0.35;
          m.userData.home = V(Math.cos(a) * r, 0.36, Math.sin(a) * r);
          m.userData.s = m.scale.x;
          m.position.copy(m.userData.home).add(V(0, 0.8, 0));
          bits.add(m);
          m.userData.flying = true;
          d.k.fly(m, m.userData.home, 320, 0.1).then(() => { m.userData.flying = false; });
        }
        d.stir = Math.max(0, d.stir - 0.3);
        this.apply(d, ui);
      },
      spoonAt(d, a) {
        d.spoon.position.set(Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42);
        d.spoon.rotation.y = -a;
      },
      angleAt(d, e) { const p = d.k.point(e, 0.5); return Math.atan2(p.z - CENTER.z, p.x - CENTER.x); },
      apply(d, ui) {
        const t = Math.min(1, d.stir), a = d.amt;
        ui.progress(t);
        const { bits, mound } = d.batter.userData;
        bits.children.forEach((b, i) => {
          const h = b.userData.home;
          if (!h) return;
          const s = Math.max(0.001, 1 - t * 1.3 + (i % 5) * 0.03);
          b.scale.setScalar(s * (b.userData.s || (b.userData.s = b.scale.x)));
          if (t > 0 && !b.userData.flying) b.position.set(h.x * (1 - t * 0.6), h.y + t * 0.08, h.z * (1 - t * 0.6));
        });
        // The heap grows with what is in it and turns to batter (chocolate batter with cocoa) as you stir.
        const tot = a.flour + a.sugar * 0.6 + a.egg * 0.5;
        const w = Math.min(1.25, tot / 1.4);
        mound.scale.set(0.5 + 0.45 * Math.min(1, w), 0.12 + 0.24 * w, 0.5 + 0.45 * Math.min(1, w));
        const cocoa = Math.min(1, a.cocoa * 0.34);
        const dry = new THREE.Color(K.flour).lerp(new THREE.Color(0x6B3E24), cocoa);
        const wet = BATTER.clone().lerp(BATTER_CHOC, cocoa);
        mound.material.color.copy(tot ? dry : new THREE.Color(0xF7E3A0)).lerp(wet, clamp(t * 1.2));
        if (t >= 1 && !this.done) this.finish(d, ui);
      },
      // What the batter turned out like decides how the sponge bakes.
      finish(d, ui) {
        this.done = true;
        const a = d.amt, m = d.mix = { rise: 1, dome: 0, crack: false, crust: 0 };
        d.cocoa = Math.min(1, a.cocoa * 0.34);
        if (a.egg < IDEAL.egg[0]) { m.rise *= 0.65; ui.flaw('Not enough egg: a flat sponge'); }
        else if (a.egg > IDEAL.egg[1]) ui.flaw('Lots of egg: a bit rubbery');
        if (a.flour < IDEAL.flour[0]) { m.rise *= 0.75; ui.flaw('Not enough flour: a flat, gooey sponge'); }
        else if (a.flour > IDEAL.flour[1]) { m.dome = 0.16; m.crack = true; ui.flaw('Too much flour: dry and cracked'); }
        if (a.sugar > IDEAL.sugar[1]) { m.dome = Math.max(m.dome, 0.12); m.crack = true; m.crust = 0.35; ui.flaw('Too much sugar: cracked and very sweet'); }
        else if (a.sugar < IDEAL.sugar[0]) { m.crust = -0.4; ui.flaw('Not much sugar: plain and pale'); }
        ui.choicesDone();
        ui.next();
      },
      down(d, e) { this.lastAngle = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.lastAngle == null || this.done) return;
        const a = this.angleAt(d, e);
        let da = a - this.lastAngle;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.lastAngle = a;
        this.spoonAt(d, a);
        if (!d.amt.flour) { ui.hint('Add some flour first'); return; }
        d.batter.userData.bits.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      up() { this.lastAngle = null; },
      // Puts in the right amounts (keeping any cocoa), then stirs it smooth.
      async skip(d, ui) {
        if (this.done) return;
        const want = { sugar: 0.45, flour: 0.6, egg: 0.6 };
        for (const id of ['sugar', 'flour', 'egg']) {
          while (d.amt[id] + 1e-6 < want[id]) { this.add(d, id, ui); await wait(90); }
          if (d.amt[id] > IDEAL[id][1]) d.amt[id] = want[id];
        }
        const from = d.stir;
        let a = 0;
        await d.k.tween(1000, (e) => {
          if (this.done) return;
          d.stir = from + (1 - from) * e;
          a += 0.25;
          this.spoonAt(d, a);
          d.batter.userData.bits.rotation.y -= 0.12;
          this.apply(d, ui);
        });
      }
    },

    {
      title: 'Pour into the tin',
      hint: 'Hold to pour. Done when it is full enough',
      hintTilt: 'Tilt your phone to pour, or hold. Done when it is full enough',
      async start(d, ui) {
        const { k } = d;
        this.held = false; this.auto = false; this.tip = 0; this.lean = 0; this.finished = false; this.ready = false;
        d.fill = 0;
        k.tween(300, (e) => d.spoon.scale.setScalar(Math.max(0.001, 1 - e))).then(() => { d.spoon.visible = false; });
        k.tween(600, (e) => d.bowl.scale.setScalar(1.45 - 0.45 * e));
        k.fly(d.bowl, BOWL_REST, 600, 0.4);
        d.tin = CM.tin();
        d.tin.position.copy(TIN);
        d.tin.scale.setScalar(0.001);
        d.cake = CM.cake();
        d.cake.position.set(TIN.x, 0.04, TIN.z);
        const col = BATTER.clone().lerp(BATTER_CHOC, d.cocoa || 0);
        d.cake.userData.sponge.material.color.copy(col);
        d.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1, 12), M.mat(col.getHex(), { roughness: 0.5 }));
        d.stream.visible = false;
        k.stage.add(d.tin, d.cake, d.stream);
        await pop(k, d.tin, 1, 500);
        this.ready = true;
        this.meter = ui.amount({ label: 'Batter in the tin', ideal: FILL });
        ui.choices([DONE], () => this.finish(d, ui));
        k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      pourTick(d, ui, dt) {
        const b = d.bowl;
        const want = this.finished ? 0 : (this.held || (this.auto && d.fill < 0.6)) ? 1 : clamp((this.lean - 0.15) / 0.35);
        this.tip += (want - this.tip) * Math.min(1, dt * 6);
        const t = this.tip;
        const P = V(TIN.x - 1.22, 1.5, TIN.z);
        b.position.lerpVectors(BOWL_REST, P, t);
        b.position.y += Math.sin(Math.PI * t) * 0.3;
        b.rotation.z = -0.85 * t;
        const { sponge } = d.cake.userData;
        // It keeps coming for as long as the bowl is tipped, right over the rim if you let it.
        const pouring = want > 0.85 && t > 0.8;
        if (pouring) {
          d.fill += dt * 0.3;
          this.meter.set(d.fill);
          ui.progress(Math.min(1, d.fill / 0.6));
          sponge.visible = true;
          sponge.scale.y = 0.02 + 0.83 * d.fill;
          const { mound, bits } = d.batter.userData;
          bits.visible = false;
          mound.scale.y = Math.max(0.04, 0.36 * (1 - 0.8 * Math.min(1, d.fill / 0.8)));
        }
        d.stream.visible = !!pouring;
        if (pouring) {
          b.updateMatrixWorld();
          const lip = b.localToWorld(V(1.08, 0.6, 0));
          const bottom = d.cake.position.y + 0.72 * sponge.scale.y;
          const len = Math.max(0.05, lip.y - bottom);
          d.stream.position.set(lip.x, bottom + len / 2, lip.z);
          d.stream.scale.y = len;
          d.stream.scale.x = d.stream.scale.z = 0.8 + 0.2 * Math.sin(performance.now() / 50);
        }
        if (this.auto && d.fill >= 0.6 && t < 0.1) this.finish(d, ui);
      },
      async finish(d, ui) {
        if (this.finished || !this.ready) return;
        this.finished = true;
        this.held = false;
        this.auto = false;
        if (this.meter.verdict() === 'little') ui.flaw(d.fill < 0.05 ? 'Hardly any batter: a tiny cake' : 'Not much batter: a thin cake');
        ui.choicesDone();
        await wait(700);
        d.k.tickers.delete(this.tick);
        ui.next();
      },
      down() { this.held = true; },
      up() { this.held = false; },
      // Tipping the phone any way tips the bowl.
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      async skip(d, ui) {
        while (!this.ready) await wait(60);
        if (d.fill >= 0.45) return this.finish(d, ui);
        this.auto = true;
      },
      end(d) { this.lean = 0; this.held = false; this.auto = false; if (this.tick) d.k.tickers.delete(this.tick); d.stream.visible = false; }
    },

    {
      title: 'Bake it',
      hint: 'Watch it rise. Take it out when it is golden',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'setup'; this.done = false; this.dead = false; this.shape = -1;
        k.fly(d.bowl, V(-4.6, 0, -1.4), 600, 0.3).then(() => { d.bowl.visible = false; });
        d.oven = CM.oven();
        d.oven.position.copy(CENTER);
        d.oven.scale.setScalar(0.001);
        d.lid = CM.ovenLid();
        d.lid.position.set(CENTER.x, 4, CENTER.z);
        k.stage.add(d.oven, d.lid);
        await pop(k, d.oven, 1, 500);
        k.fly(d.tin, CENTER.clone(), 600, 1.2);
        await k.fly(d.cake, V(CENTER.x, 0.04, CENTER.z), 600, 1.2);
        await k.fly(d.lid, V(CENTER.x, 1.18, CENTER.z), 500, 0, ease.out);
        this.phase = 'bake';
        // How the sponge will come out: the batter, and how full the tin is.
        const m = d.mix || { rise: 1, dome: 0, crack: false, crust: 0 }, f = d.fill;
        const fillRise = f < FILL[0] ? 0.3 + f * 1.4 : 1 + Math.min(0.14, Math.max(0, f - FILL[1]) * 0.6);
        this.rise = m.rise * fillRise;
        this.s0 = 0.02 + 0.83 * f;
        this.dome = m.dome;
        const { sponge } = d.cake.userData;
        this.raw = sponge.material.color.clone();
        this.baked = new THREE.Color(CM.SPONGES.baked).lerp(new THREE.Color(CM.SPONGES.choc), d.cocoa || 0);
        if (m.crust > 0) this.baked.lerp(new THREE.Color(0x8A4A1C), m.crust);
        if (m.crust < 0) this.baked.lerp(new THREE.Color(K.batter), -m.crust);
        // Batter that rises past the rim of the tin spills over it (or, far too full, overflows).
        if (f > SPILL || (f > FILL[1] && CM.H * this.rise > 0.6)) {
          const sp = d.cake.userData.spill = CM.spill();
          sp.position.y = Math.min(0.6, CM.H * this.rise - 0.04);
          sp.material.color.copy(this.raw);
          d.cake.add(sp);
          if (f <= SPILL) ui.flaw('Overfilled: it spilled over the tin');
        }
        const burnt = new THREE.Color(CM.SPONGES.burnt);
        const h = this.h = ui.heat({
          food: 'cake', kind: 'burn', ruin: 'burnt', cookS: 6, goodS: 3.5, overS: 2.5, objects: [d.cake, d.tin], action: 'Take it out',
          // The sponge darkens and dries out; the tin stays a tin.
          look: (t) => {
            sponge.material.color.copy(this.baked).lerp(burnt, t * 0.85);
            sponge.scale.y = this.rise * (1 - 0.08 * t);
            const sp = d.cake.userData.spill;
            if (sp) sp.material.color.copy(this.baked).lerp(burnt, t * 0.85);
          }
        });
        k.tickers.add(this.tick = (dt) => this.bakeTick(d, ui, dt));
        h.done.then((how) => {
          if (how === 'over') ui.flaw('Baked a bit long: dry sponge');
          this.reveal(d, ui);
        });
      },
      bakeTick(d, ui, dt) {
        if (this.dead) return;
        const h = this.h, lv = Math.min(1, h.level);
        d.lid.userData.coil.emissiveIntensity = 3.2;
        d.oven.userData.light.intensity = 7;
        const { sponge } = d.cake.userData;
        if (h.level < 1) {
          sponge.scale.y = this.s0 + (this.rise - this.s0) * ease.out(lv);
          sponge.material.color.copy(this.raw).lerp(this.baked, lv);
          const sp = d.cake.userData.spill;
          if (sp) sp.material.color.copy(this.raw).lerp(this.baked, lv);
        }
        // A heavy batter domes up and splits as it sets.
        if (this.dome) {
          const step = Math.round(clamp((lv - 0.4) / 0.6) * 10);
          if (step !== this.shape) { this.shape = step; CM.shapeSponge(sponge, this.dome * step / 10); }
          if (d.mix.crack && lv > 0.8 && !d.cake.userData.crack) {
            const c = d.cake.userData.crack = CM.crack();
            c.position.y = (CM.H + this.dome) * this.rise + 0.004;
            c.rotation.y = 0.5;
            d.cake.add(c);
          }
        }
        // Too full: it rises over the rim, and past a point it pours over the oven floor.
        const sp = d.cake.userData.spill;
        if (sp) {
          const over = d.fill > SPILL;
          const g = clamp((lv - 0.35) / 0.4) * (over ? 1.9 : 0.6 + (d.fill - FILL[1]) * 2.5);
          sp.scale.set(Math.max(0.001, 1 + g * 0.05), Math.max(0.001, 1 + g * 0.05), Math.max(0.001, g));
          if (over && lv >= 0.75) {
            this.dead = true;
            for (let i = 0; i < 6; i++) d.k.puff(V(CENTER.x, 1.2, CENTER.z), 1.4, 0.8, 0x6B5A4A);
            // Lid up: batter all over the tin and pooled on the oven floor.
            d.k.fly(d.lid, V(3.6, 0.3, -1.8), 600, 1.4).then(() => { d.lid.visible = false; });
            d.oven.userData.light.intensity = 0;
            d.lid.userData.coil.emissiveIntensity = 0;
            const pool = CM.icingPool(sp.material.color.getHex());
            pool.position.y = -0.03;
            pool.scale.setScalar(0.001);
            d.cake.add(pool);
            d.k.tween(600, (e) => { pool.scale.setScalar(Math.max(0.001, 1.25 * e)); sp.scale.z = 1.9 + e; });
            ui.ruin({ title: 'The cake overflowed', hint: 'Too much batter in the tin. Throw it away and start again', objects: [d.cake, d.tin] });
            return;
          }
        }
        if (Math.random() < dt * 6) {
          const a = Math.random() * Math.PI * 2;
          d.k.puff(V(CENTER.x + Math.cos(a) * 1.35, 1.5, CENTER.z + Math.sin(a) * 1.35), 0.2, 0.5);
        }
      },
      // Lifting the lid early: still liquid, it is left alone; nearly set, it comes out and sinks.
      down(d, e, ui) {
        const h = this.h;
        if (this.phase !== 'bake' || !h || h.state === 'off' || h.state === 'ruined' || this.dead) return;
        if (h.level >= 1) return h.takeOff();
        if (h.level < 0.5) return ui.hint('Still runny inside. Give it longer');
        h.stop();
        this.sink = true;
        ui.flaw('Underbaked: sunk in the middle');
        this.reveal(d, ui);
      },
      async reveal(d, ui) {
        if (this.done) return;
        this.done = true;
        this.phase = 'done';
        d.k.tickers.delete(this.tick);
        d.lid.userData.coil.emissiveIntensity = 0;
        d.oven.userData.light.intensity = 0;
        const { sponge } = d.cake.userData;
        d.rise = sponge.scale.y;
        let bump = this.dome && this.shape > 0 ? this.dome * this.shape / 10 : 0;
        if (this.sink) {
          const from = bump;
          await d.k.tween(700, (e) => CM.shapeSponge(sponge, from - 0.3 * e));
          bump = from - 0.3;
        }
        d.bump = bump * d.rise;
        d.top = CM.H * d.rise + 0.04;
        d.crumb = new THREE.Color(K.crumb).lerp(new THREE.Color(CM.SPONGES.chocCrumb), d.cocoa || 0).getHex();
        if (this.sink) d.crumb = new THREE.Color(d.crumb).lerp(new THREE.Color(K.batter), 0.5).getHex();
        await wait(400);
        for (let i = 0; i < 12; i++) d.k.puff(V(CENTER.x, 1.3, CENTER.z), 1.6, 1.1);
        await d.k.fly(d.lid, V(3.6, 0.3, -1.8), 700, 1.4);
        d.lid.visible = false;
        ui.next();
      },
      end(d) { if (this.tick) d.k.tickers.delete(this.tick); }
    },

    {
      title: 'Ice the cake',
      hint: 'Pick an icing and drag over the cake. Done when it looks good',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'setup'; this.drag = false; this.last = null; this.done = false; this.spin = 0; this.spinning = false;
        this.used = 0; this.slid = 0;
        this.top = []; this.side = new Array(36).fill(false);
        const step = (RF * 2) / 14;
        for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) {
          const x = -RF + step * (i + 0.5), z = -RF + step * (j + 0.5);
          if (Math.hypot(x, z) < RF - 0.06) this.top.push({ x, z, on: false });
        }
        // Out of the oven and onto the plate.
        k.fly(d.oven, V(4.8, 0, -0.8), 600, 0.3).then(() => { d.oven.visible = false; d.oven.userData.light.intensity = 0; });
        k.fly(d.tin, V(CENTER.x, 1.3, CENTER.z), 500, 0);
        await k.fly(d.cake, V(CENTER.x, 1.34, CENTER.z), 500, 0);
        addPlate(d);
        d.plate.scale.setScalar(0.001);
        await pop(k, d.plate, 1, 450);
        k.fly(d.tin, V(-4.4, 0.4, -1.2), 600, 0.6).then(() => { d.tin.visible = false; });
        await k.fly(d.cake, V(CENTER.x, CENTER.y + ON_PLATE, CENTER.z), 450, 0, ease.out);
        addIcing(d, false);
        d.bag = CM.pipingBag();
        d.bag.position.copy(TOOL_HOME);
        d.bag.scale.setScalar(0.001);
        k.stage.add(d.bag);
        await pop(k, d.bag);
        this.meter = ui.amount({ label: 'Icing', ideal: ICE });
        ui.choices([
          { id: 'pink', name: 'Pink', swatch: CM.ICINGS.pink.css },
          { id: 'choc', name: 'Chocolate', swatch: CM.ICINGS.choc.css },
          { id: 'vanilla', name: 'Vanilla', swatch: CM.ICINGS.vanilla.css },
          { id: 'mint', name: 'Mint', swatch: CM.ICINGS.mint.css },
          DONE
        ], (id) => {
          if (id === 'done') return this.finish(d, ui);
          d.icingCol = id;
          d.bag.children[0].material.color.setHex(CM.ICINGS[id].hex);
        });
        this.phase = 'paint';
      },
      // Ice the spot under the pointer: the top, and the side too when near the edge.
      paint(d, p, ui) { const l = toLocal(d, p); this.paintLocal(d, l.x, l.z, ui); },
      paintLocal(d, lx, lz, ui) {
        const before = ui ? this.coverage() : 0;
        const dist = Math.hypot(lx, lz);
        const { top, side } = d.icing.userData;
        const col = CM.ICINGS[d.icingCol];
        const br = 0.3;
        if (dist < RF + 0.2) {
          CM.dab(top.material.map, (lx / RF + 1) * 128, (lz / RF + 1) * 128, (br / (2 * RF)) * 256, col);
          for (const c of this.top) if (!c.on && Math.hypot(c.x - lx, c.z - lz) < br) c.on = true;
        }
        if (dist > R * 0.66 && dist < RF + 1) {
          let u = Math.atan2(lx, lz) / (Math.PI * 2);
          if (u < 0) u += 1;
          const hw = 0.34 / RF;
          CM.band(side.material.map, u * 512, (hw / (Math.PI * 2)) * 512, col);
          for (let i = 0; i < 36; i++) {
            let da = Math.abs((i + 0.5) / 36 - u);
            da = Math.min(da, 1 - da) * Math.PI * 2;
            if (da < hw * 0.9) this.side[i] = true;
          }
        }
        // Icing goes on where it is spread: covering the cake once is about right, going over and over adds more.
        if (ui) this.addIcing(d, 0.00025 + 0.6 * Math.max(0, this.coverage() - before), ui);
      },
      // Every stroke uses up icing. Too much and it slides down the sides onto the plate.
      addIcing(d, v, ui) {
        this.used += v;
        this.meter.set(this.used);
        const want = this.used > ICE[1] ? Math.min(18, Math.floor((this.used - ICE[1]) / 0.03) + 1) : 0;
        while (this.slid < want) this.drip(d, ui);
      },
      drip(d, ui) {
        const i = this.slid++;
        const color = CM.ICINGS[d.icingCol].hex;
        if (i === 0) {
          ui.hint('That is a lot of icing. It is sliding off');
          d.icePool = CM.icingPool(color);
          d.icePool.position.y = 0.006;
          d.icePool.scale.setScalar(0.001);
          d.cake.add(d.icePool);
        }
        const a = i * 2.39 + 0.3, len = Math.max(0.12, d.top * (0.45 + (i % 3) * 0.2));
        const g = CM.icingDrip(color, len);
        g.position.set(Math.cos(a) * (RF + 0.012), d.top, Math.sin(a) * (RF + 0.012));
        g.rotation.y = -a + Math.PI / 2;
        g.scale.set(1, 0.001, 1);
        d.cake.add(g);
        d.drips.push(g);
        d.k.tween(700, (e) => g.scale.set(1, Math.max(0.001, e), 1));
        const s = Math.min(1, 0.3 + i * 0.06);
        d.k.tween(500, () => d.icePool.scale.setScalar(s));
      },
      coverage() {
        const t = this.top.filter((c) => c.on).length / this.top.length;
        const s = this.side.filter(Boolean).length / this.side.length;
        return 0.6 * t + 0.4 * s;
      },
      stroke(d, p, ui) {
        if (this.last) {
          const n = Math.ceil(flat(p, this.last) / 0.08);
          for (let i = 1; i <= n; i++) this.paint(d, this.last.clone().lerp(p, i / n), ui);
        } else this.paint(d, p, ui);
        this.last = p.clone();
        d.bag.position.set(p.x, topY(d) + 0.06, p.z);
        if (ui) ui.progress(this.coverage() / 0.9);
      },
      async finish(d, ui) {
        if (this.done || this.phase === 'setup') return;
        this.done = true;
        this.phase = 'done';
        this.drag = false;
        const { k } = d;
        const v = this.meter.verdict();
        d.iced = this.used > 0.04;
        if (v === 'little') ui.flaw(d.iced ? 'Thin icing: the cake shows through' : 'No icing: a bare sponge');
        if (v === 'much') ui.flaw('Too much icing: it slid off');
        // A cracked sponge shows through the icing.
        if (d.cake.userData.crack && d.iced) CM.crackLine(d.icing.userData.top.material.map);
        ui.choicesDone();
        this.meter.done();
        k.fly(d.bag, V(4.4, 1, 1.4), 500, 0.4).then(() => { d.bag.visible = false; });
        if (d.iced) {
          addRosettes(d, true);
          await wait(14 * 45 + 350);
        } else await wait(400);
        ui.next();
      },
      // Two fingers spin the cake on its plate like a turntable; the bag stays put and pipes a spiral.
      spinAt() { const r = RF * 0.92 - ((this.spin / (Math.PI * 2)) % 3) * 0.36; return V(CENTER.x + 0.15, 0, CENTER.z + Math.max(0.05, r)); },
      twoDown(d) {
        if (this.phase !== 'paint') return;
        this.drag = false;
        this.spinning = true;
        const p = this.spinAt();
        d.k.fly(d.bag, V(p.x, topY(d) + 0.06, p.z), 250, 0.2);
      },
      twist(d, da, ui) {
        if (this.phase !== 'paint' || !this.spinning) return;
        d.cake.rotation.y -= da;
        d.plate.rotation.y -= da;
        this.spin += Math.abs(da);
        const p = this.spinAt();
        d.bag.position.set(p.x, topY(d) + 0.06, p.z);
        this.last = null;
        this.paint(d, p, ui);
        ui.progress(this.coverage() / 0.9);
      },
      twoUp(d) {
        if (!this.spinning) return;
        this.spinning = false;
        if (this.phase === 'paint') d.k.fly(d.bag, TOOL_HOME, 350, 0.2);
      },
      down(d, e, ui) {
        if (this.phase !== 'paint') return;
        this.drag = true;
        this.last = null;
        this.stroke(d, d.k.point(e, topY(d)), ui);
      },
      move(d, e, ui) { if (this.drag && this.phase === 'paint') this.stroke(d, d.k.point(e, topY(d)), ui); },
      up(d) {
        if (!this.drag) return;
        this.drag = false;
        if (this.phase === 'paint') d.k.fly(d.bag, TOOL_HOME, 350, 0.2);
      },
      // A neat coat: a spiral, then any gaps filled, about the right amount.
      async skip(d, ui) {
        while (this.phase === 'setup') await wait(60);
        if (this.phase !== 'paint') return;
        this.phase = 'auto';
        this.drag = false;
        this.last = null;
        const used = this.used;
        await d.k.tween(1500, (e) => {
          const a = e * Math.PI * 2 * 3.2, r = (RF + 0.15) * (1 - e * 0.95);
          this.stroke(d, V(CENTER.x + Math.cos(a) * r, 0, CENTER.z + Math.sin(a) * r), null);
        }, ease.linear);
        const left = this.top.filter((c) => !c.on);
        const sides = this.side.map((on, i) => (on ? -1 : i)).filter((i) => i >= 0);
        for (const c of left) this.paintLocal(d, c.x, c.z);
        for (const i of sides) { const a = ((i + 0.5) / 36) * Math.PI * 2; this.paintLocal(d, Math.sin(a) * RF, Math.cos(a) * RF); }
        if (used < 0.65) this.addIcing(d, 0.65 - used, ui);
        ui.progress(1);
        this.phase = 'paint';
        this.finish(d, ui);
      }
    },

    {
      title: 'Add sprinkles',
      hint: 'Drag across the cake. Done when it looks good',
      hintTilt: 'Shake your phone, or drag across the cake. Done when it looks good',
      async start(d, ui) {
        this.phase = 'setup'; this.drag = false; this.last = null; this.dist = 0; this.done = false; this.count = 0; this.overCake = false;
        this.kind = 'rainbow';
        d.shaker = CM.shaker();
        d.shaker.position.copy(TOOL_HOME).add(V(0, 0.3, 0));
        d.shaker.scale.setScalar(0.001);
        d.k.stage.add(d.shaker);
        await pop(d.k, d.shaker);
        ui.choices([
          { id: 'rainbow', name: 'Rainbow', swatch: '#F28BB5', make: (s) => TOPPINGS.sprinkles.make(s) },
          { id: 'choc', name: 'Chocolate', swatch: '#4A2A18' },
          DONE
        ], (id) => { if (id === 'done') this.finish(d, ui); else this.kind = id; });
        this.phase = 'shake';
      },
      // One sprinkle falls from the shaker onto the icing near p.
      drop(d, p, ui) {
        this.count++;
        ui.progress(Math.min(1, this.count / SPRINKLE_GOAL));
        if (d.sprinkles.length >= 600) return;
        const l = toLocal(d, p);
        let lx = l.x + (Math.random() - 0.5) * 0.45, lz = l.z + (Math.random() - 0.5) * 0.45;
        const r = Math.hypot(lx, lz), max = RF - 0.3;
        if (r > max) { lx *= max / r; lz *= max / r; }
        const s = addSprinkle(d, lx, lz, this.kind);
        const y1 = s.position.y;
        s.position.y = y1 + 0.9;
        d.k.tween(380 + Math.random() * 200, (e) => { s.position.y = y1 + 0.9 * (1 - e); }, easeIn);
      },
      trail(d, p, ui) {
        d.shaker.position.set(p.x, topY(d) + 1.05, p.z);
        d.shaker.rotation.z = Math.sin(performance.now() / 40) * 0.25;
        if (this.last) this.dist += flat(p, this.last);
        else this.dist += 0.1;
        this.last = p.clone();
        while (this.dist > 0.09 && !this.done) { this.dist -= 0.09; this.drop(d, p, ui); }
      },
      async finish(d, ui) {
        if (this.done || this.phase === 'setup') return;
        this.done = true;
        this.phase = 'done';
        ui.choicesDone();
        await wait(600);
        d.k.fly(d.shaker, V(4.4, 1.2, 1.2), 500, 0.4).then(() => { d.shaker.visible = false; });
        ui.next();
      },
      // A shake of the phone shakes the jar: a burst of sprinkles all over.
      async shake(d, strength, ui) {
        if (this.phase !== 'shake' || this.drag) return;
        const n = Math.round(4 + strength * 4);
        if (!this.overCake) { this.overCake = true; d.k.fly(d.shaker, V(CENTER.x + 0.2, topY(d) + 1.05, CENTER.z), 250, 0.2); }
        d.k.tween(300, (e) => { d.shaker.rotation.z = Math.sin(e * Math.PI * 4) * 0.4; });
        for (let i = 0; i < n && !this.done; i++) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (RF - 0.3);
          this.drop(d, V(CENTER.x + Math.cos(a) * r, 0, CENTER.z + Math.sin(a) * r), ui);
          await wait(25);
        }
      },
      down(d, e, ui) {
        if (this.phase !== 'shake') return;
        this.drag = true;
        this.overCake = false;
        this.last = null;
        this.trail(d, d.k.point(e, topY(d)), ui);
      },
      move(d, e, ui) { if (this.drag && this.phase === 'shake') this.trail(d, d.k.point(e, topY(d)), ui); },
      up(d) {
        if (!this.drag) return;
        this.drag = false;
        if (this.phase === 'shake') { d.shaker.rotation.z = 0; d.k.fly(d.shaker, TOOL_HOME.clone().add(V(0, 0.3, 0)), 350, 0.2); }
      },
      async skip(d, ui) {
        while (this.phase === 'setup') await wait(60);
        if (this.phase !== 'shake') return;
        this.drag = false;
        this.last = null;
        this.phase = 'auto';
        await d.k.tween(1400, (e) => {
          if (this.done) return;
          const a = e * Math.PI * 4, r = 0.85 * Math.sin(e * Math.PI * 3 + 0.4);
          this.trail(d, V(CENTER.x + Math.cos(a) * r, 0, CENTER.z + Math.sin(a) * r * 0.8), ui);
        }, ease.linear);
        while (this.count < SPRINKLE_GOAL) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (RF - 0.3);
          this.drop(d, V(CENTER.x + Math.cos(a) * r, 0, CENTER.z + Math.sin(a) * r), ui);
          await wait(12);
        }
        this.phase = 'shake';
        this.finish(d, ui);
      }
    },

    {
      title: 'Candles on top',
      hint: 'Tap the cake to add candles, as many as you like',
      start(d, ui) {
        const { k } = d;
        this.phase = 'place'; this.held = false; this.auto = false; this.lightT = 0; this.done = false; this.struck = false;
        d.candles = [];
        ui.choices([{ id: 'light', name: 'Light them', swatch: '#F4CB4A' }], () => this.lightUp(d, ui));
        k.tickers.add(this.tick = (dt) => this.lightTick(d, ui, dt));
      },
      async place(d, x, z, ui) {
        const { k } = d;
        const i = d.candles.length;
        const c = addCandle(d, i, x, z);
        const end = c.position.clone();
        c.position.copy(V(2.2, 0.4, 1.6).sub(d.cake.position));
        ui.progress(Math.min(0.5, d.candles.length * 0.1));
        await k.fly(c, end, 480, 1.1);
        await k.tween(160, (e) => c.scale.set(1 + 0.15 * Math.sin(Math.PI * e), 1 - 0.12 * Math.sin(Math.PI * e), 1 + 0.15 * Math.sin(Math.PI * e)));
      },
      lightUp(d, ui) {
        if (this.phase !== 'place') return;
        ui.choicesDone();
        if (!d.candles.length) { this.phase = 'done'; this.done = true; d.k.tickers.delete(this.tick); ui.next(); return; }
        this.matchIn(d, ui);
      },
      async matchIn(d, ui) {
        this.phase = 'match';
        d.match = CM.match(d.k.puffTex);
        d.match.position.copy(TOOL_HOME).add(V(0, 0.2, 0));
        d.match.rotation.z = 0.5;
        d.match.scale.setScalar(0.001);
        d.k.stage.add(d.match);
        await pop(d.k, d.match, 1.3);
        this.phase = 'light';
        ui.hint('Press and hold to light them');
      },
      lightTick(d, ui, dt) {
        if (this.phase !== 'light' || this.done) return;
        const on = this.held || this.auto;
        if (!on) return;
        const per = Math.min(0.6, 4 / d.candles.length), n = d.candles.length;
        if (!this.struck) {
          this.struck = true;
          d.match.userData.lit = 0.001;
          d.k.tween(250, (e) => { d.match.userData.lit = e; }, ease.back);
        }
        this.lightT += dt;
        const cur = Math.min(n - 1, Math.floor(this.lightT / per));
        const c = d.candles[cur];
        const at = c.localToWorld(V(0.1, 0.78, 0.06));
        d.match.position.lerp(at, Math.min(1, dt * 9));
        d.candles.forEach((cn, j) => {
          const t = clamp((this.lightT - j * per - 0.3) / 0.25);
          if (t > 0 && !cn.userData.lit) d.k.puff(cn.localToWorld(V(0, 0.7, 0)), 0.04, 0.2);
          cn.userData.lit = t;
        });
        ui.progress(0.5 + 0.5 * clamp(this.lightT / (n * per)));
        if (this.lightT >= n * per + 0.3) this.finish(d, ui);
      },
      async finish(d, ui) {
        if (this.done) return;
        this.done = true;
        d.lit = true;
        d.k.tickers.delete(this.tick);
        await wait(250);
        await d.k.fly(d.match, V(4.2, 1.2, 0.8), 500, 0.5);
        d.match.visible = false;
        d.match = null;
        ui.next();
      },
      down(d, e, ui) {
        if (this.phase === 'place') {
          const p = toLocal(d, d.k.point(e, topY(d)));
          const r = Math.hypot(p.x, p.z), max = RF - 0.2;
          if (r > RF + 0.3) return;
          if (r > max) { p.x *= max / r; p.z *= max / r; }
          if (d.candles.some((c) => Math.hypot(c.position.x - p.x, c.position.z - p.z) < 0.16)) return;
          this.place(d, p.x, p.z, ui);
        } else this.held = true;
      },
      up() { this.held = false; },
      async skip(d, ui) {
        if (this.phase === 'place') {
          if (!d.candles.length) for (let i = 0; i < SPOTS.length; i++) { this.place(d, SPOTS[i].x, SPOTS[i].z, ui); await wait(150); }
          await wait(500);
          this.lightUp(d, ui);
        }
        this.auto = true;
      },
      end(d) {
        this.held = false; this.auto = false;
        d.k.tickers.delete(this.tick);
      }
    }
  ],

  // The table once cooking is done: lit candles, a knife, a little plate and a fork.
  async serve(d) {
    addTable(d);
    for (const o of [d.dessert, d.fork, d.knife]) o.scale.setScalar(0.001);
    pop(d.k, d.dessert);
    await wait(90);
    pop(d.k, d.knife);
    await wait(90);
    await pop(d.k, d.fork);
  },

  // Everything finished and on the table at once, candles in but not lit yet.
  setupServed(k) {
    const d = base(k);
    addPlate(d);
    d.cake = CM.cake();
    cakeOnPlate(d);
    const { sponge } = d.cake.userData;
    sponge.visible = true;
    sponge.scale.y = 1;
    sponge.material.color.setHex(K.baked);
    k.stage.add(d.cake);
    addIcing(d, true);
    addRosettes(d, false);
    for (let i = 0; i < SPRINKLE_GOAL; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (RF - 0.3);
      addSprinkle(d, Math.cos(a) * r, Math.sin(a) * r);
    }
    SPOTS.forEach((s, i) => addCandle(d, i));
    addTable(d);
    flicker(d);
    return d;
  },

  // Candles out, then a striped bakery box comes down over the cake and a ribbon ties it.
  async wrap(d, instant = false) {
    const { k } = d;
    if (d.lit) await snuff(d, instant ? 0 : 60);
    d.box = d.box || CM.giftBox(1.6, 1.62);
    d.bow = d.bow || CM.boxRibbon(1.6, 1.62);
    d.box.visible = d.bow.visible = true;
    d.bow.position.copy(CENTER);
    k.stage.add(d.box, d.bow);
    if (instant) {
      d.box.position.copy(CENTER);
      d.bow.scale.setScalar(1);
      return;
    }
    d.box.position.set(CENTER.x, 4.5, CENTER.z);
    d.bow.scale.setScalar(0.001);
    await k.fly(d.box, CENTER.clone(), 700, 0, ease.out);
    await k.tween(160, (e) => d.box.scale.set(1 + 0.04 * Math.sin(Math.PI * e), 1 - 0.04 * Math.sin(Math.PI * e), 1 + 0.04 * Math.sin(Math.PI * e)));
    await k.tween(520, (e) => d.bow.scale.set(Math.max(0.001, e), 1, Math.max(0.001, e)), ease.back);
  },

  // The ribbon slips off, the lid lifts away, the walls fall open, and the candles light themselves.
  async unwrap(d) {
    const { k } = d;
    await k.tween(380, (e) => d.bow.scale.set(Math.max(0.001, 1 - e), 1, Math.max(0.001, 1 - e)), ease.inOut);
    d.bow.visible = false;
    const { lid, walls } = d.box.userData;
    k.tween(650, (e) => { lid.rotation.z = -0.9 * e; lid.rotation.x = 0.3 * e; });
    await k.fly(lid, V(3.4, 0.6, -1.4), 650, 2.2);
    lid.visible = false;
    await k.tween(650, (e) => walls.forEach((w) => {
      w.rotation.x = 1.75 * e;
      w.scale.setScalar(Math.max(0.001, 1 - clamp((e - 0.5) * 2)));
    }), easeIn);
    d.box.visible = false;
    await wait(250);
    // The surprise: one by one, the candles catch.
    for (const c of d.candles) {
      const at = c.localToWorld(V(0, 0.7, 0));
      k.puff(at, 0.05, 0.25);
      k.tween(320, (e) => { c.userData.lit = e; }, ease.back);
      await wait(200);
    }
    d.lit = true;
    await wait(300);
  },

  eatables(d) {
    d.eating = true;
    if (!d.cut) {
      if (d.lit) wishCard();
      return [d.cake, d.plate];
    }
    return d.slices.filter((s) => s.visible && !s.userData.eaten);
  },

  // The first tap blows out the candles and cuts the cake. After that, a slice moves to the little
  // plate and the fork takes it in two bites.
  async bite(d, piece) {
    if (!d.cut) { await blowAndCut(d); return; }
    const { k } = d;
    piece.userData.eaten = true;
    k.stage.attach(piece);
    const P = V(DESSERT.x, 0.08, DESSERT.z);
    const r0 = piece.rotation.y, r1 = r0 + piece.userData.mid - d.cake.rotation.y + Math.PI * 0.85;
    k.tween(520, (e) => { piece.rotation.y = r0 + (r1 - r0) * e; });
    await k.fly(piece, P, 520, 0.9);
    const fork = d.fork;
    const home = fork.position.clone();
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    for (const s of [0.6, 0.001]) {
      await k.fly(fork, V(P.x + 0.15, 0.55, P.z + 0.35), 260, 0.3);
      const s0 = piece.scale.x;
      k.tween(200, (e) => piece.scale.setScalar(s0 + (s - s0) * e));
      await k.fly(fork, mouth, 380, 0.3, easeIn);
    }
    piece.visible = false;
    await k.fly(fork, home, 320, 0.3);
  }
};
