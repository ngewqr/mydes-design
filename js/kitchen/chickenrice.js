// Hainanese chicken rice 海南鸡饭: poach a whole chicken, plunge it into ice water, fry the rice in
// chicken fat, cook it in stock, chop the chicken over cucumber, drizzle soy and sesame, and set out
// the three sauces. Poaching and both rice steps run in real time: left too long, the chicken is
// spoiled and the rice burns. Salt, stock and soy are free amounts with consequences.
// Each step has the words shown on screen, pointer handlers and a skip.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as R from './chickenrice-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeIn = (t) => t * t * t;
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const lerpColor = (m, from, to, t) => m.color.setHex(from).lerp(new THREE.Color(to), t);
const rnd = (a, b) => a + Math.random() * (b - a);
// A heat step gives each cooked piece its own copy of its material; put the shared ones back.
const reshare = (root, mats) => root.traverse((m) => {
  const key = m.isMesh && m.material && m.material.userData && m.material.userData.share;
  if (key && mats[key]) m.material = mats[key];
});

const POT = V(0, 0, -1.0);
const START = V(0, 0, 1.35);
const RICEPOT = V(0.15, 0, -0.75);
const BOARD = V(-0.75, 0, -0.55);
const CHOP = V(0.85, 0, 1.2);
const PLATE = V(0.25, 0, 0.95);
const RICE = V(-1.75, 0, -0.35);
const SOUP = V(1.85, 0, -0.5);
const SAUCES = [['chilli', V(-0.95, 0, -1.8), 'Chilli sauce'], ['ginger', V(0.15, 0, -1.8), 'Ginger paste'], ['soy', V(1.25, 0, -1.8), 'Dark soy']];
const CHICKEN_S = 0.62;
const SLICES = 6;

// Free choices along the way. Ids carry the dish, since chip pictures are kept by id.
const BROTH = [
  { id: 'crb-ginger', name: 'Ginger', swatch: '#EBD49A', make: () => R.gingerSlice() },
  { id: 'crb-onion', name: 'Spring onion', swatch: '#79A852', make: () => R.onionKnot() },
  { id: 'crb-garlic', name: 'Garlic', swatch: '#F4EEDC', make: () => R.garlicClove() },
  { id: 'crb-salt', name: 'Salt', swatch: '#F4F4F0' }
];
const AROMATICS = [
  { id: 'crf-garlic', name: 'Garlic', swatch: '#F2E8C8', make: () => R.riceBits('garlic', 10, 0.12) },
  { id: 'crf-shallot', name: 'Shallot', swatch: '#B8607A', make: () => R.riceBits('shallot', 8, 0.12) },
  { id: 'crf-ginger', name: 'Ginger', swatch: '#E6C866', make: () => R.riceBits('ginger', 10, 0.12) },
  { id: 'crf-pandan', name: 'Pandan', swatch: '#3F8C3A', make: () => R.pandan() }
];
const TOPS = [
  { id: 'crt-sesame', name: 'Sesame', swatch: '#F6EBD2', make: () => R.sliceTop('sesame', 14) },
  { id: 'crt-onion', name: 'Spring onion', swatch: '#79A852', make: () => R.sliceTop('onion', 5) },
  { id: 'crt-coriander', name: 'Coriander', swatch: '#4F8F3A', make: () => R.sliceTop('coriander', 6) },
  { id: 'crt-shallot', name: 'Fried shallots', swatch: '#B4703A', make: () => R.sliceTop('shallot', 7) },
  { id: 'crt-chilli', name: 'Chilli', swatch: '#D2381E', make: () => R.sliceTop('chilli', 5) },
  { id: 'crt-done', name: 'Done', swatch: '#E0743A' }
];

// Where slice i lies on the plate (local to the plate), side by side over the cucumber.
const sliceSpot = (i) => ({ pos: V((i - 2.5) * 0.24, 0.1 + 0.012 * i, -0.1 + (i % 2) * 0.05), rot: (i % 2 ? 0.08 : -0.08), tilt: 0.18 });

function addCucumbers(plate) {
  for (let j = 0; j < 9; j++) {
    const c = R.cucumber();
    const a = 0.25 + (j / 8) * (Math.PI - 0.5);
    c.position.set(Math.cos(a) * 0.85, 0.085 + j * 0.002, Math.sin(a) * 0.6 + 0.05);
    c.rotation.set(0.08, 0, (j - 4) * 0.03);
    plate.add(c);
  }
  // A few slices tucked under the chicken.
  for (let j = 0; j < 5; j++) {
    const c = R.cucumber();
    c.position.set((j - 2) * 0.3, 0.08, -0.1);
    plate.add(c);
  }
}

function sauceSet(k, d, filled, scale = 1) {
  d.sauces = SAUCES.map(([kind, at, label]) => {
    const s = R.sauceDish(kind);
    s.position.copy(at);
    s.scale.setScalar(scale);
    s.userData.label = label;
    s.userData.filled = filled;
    s.userData.fill.visible = filled;
    k.stage.add(s);
    return s;
  });
}

export const chickenrice = {
  id: 'chickenrice',
  name: 'Chicken rice',
  blurb: 'Poach the chicken just right, rice in stock, sauces your way',
  color: '#8A5A12',
  piece: 'bite',
  ready: 'Chicken rice is ready',
  wrapHint: 'Under the cloche, tied with string',
  openHint: 'Tap the cloche to open it',

  setup(k) {
    const d = { k, slices: [] };
    d.pot = R.stockPot(1.2, true);
    d.pot.position.copy(POT);
    k.stage.add(d.pot);
    d.board = R.board(1.0);
    d.board.position.copy(START);
    k.stage.add(d.board);
    d.chicken = R.chicken();
    d.chicken.scale.setScalar(CHICKEN_S);
    d.chicken.position.set(START.x, 0.1, START.z);
    d.chicken.rotation.y = 0.15;
    k.stage.add(d.chicken);
    d.bubbleT = 0;
    k.tickers.add(d.potTick = (dt) => this.bubbles(d, dt));
    return d;
  },

  // Bubbles rise in the broth; faster while it simmers.
  bubbles(d, dt) {
    if (!d.pot || !d.pot.visible) return;
    const { bubbles, r } = d.pot.userData;
    const rate = d.simmering ? 14 : 2.5;
    d.bubbleT += dt * rate;
    for (const b of bubbles.children) {
      if (b.visible) {
        b.userData.age += dt;
        const a = b.userData.age / 0.6;
        if (a >= 1) b.visible = false;
        else b.scale.setScalar(Math.sin(Math.PI * a) * b.userData.size);
      } else if (d.bubbleT >= 1) {
        d.bubbleT -= 1;
        const an = Math.random() * Math.PI * 2, dist = Math.sqrt(Math.random()) * r * 0.85;
        b.position.set(Math.cos(an) * dist, 0, Math.sin(an) * dist);
        b.userData = { age: 0, size: 0.6 + Math.random() * 0.9 };
        b.visible = true;
      }
    }
    d.bubbleT = Math.min(d.bubbleT, 2);
    d.pot.userData.floats.rotation.y += dt * (d.simmering ? 0.5 : 0.08);
  },

  steps: [
    {
      title: 'Poach the chicken',
      hint: 'Drop in what you like, then drag the chicken into the pot',
      hintTilt: 'Drop in what you like, then tilt the phone forward to lower the chicken in',
      start(d, ui) {
        this.phase = 'drop'; this.drag = null; this.h = null;
        d.salt = 0;
        d.broth = {};
        this.salt = ui.amount({ label: 'Salt', ideal: [0.3, 0.7] });
        ui.choices(BROTH, (id) => this.add(d, id));
        // The sensors only wake up as the dish is chosen: show the tilt hint once they do.
        for (const ms of [400, 1200]) setTimeout(() => { if (this.phase === 'drop' && ui.tilting) ui.hint(this.hintTilt); }, ms);
      },
      // Each tap drops more in: ginger, spring onion and garlic float, salt dissolves.
      add(d, id) {
        const { k } = d;
        const kind = id.slice(4);
        d.broth[kind] = (d.broth[kind] || 0) + 1;
        if (kind === 'salt') {
          d.salt += 0.18;
          this.salt.set(d.salt);
          for (let i = 0; i < 4; i++) k.puff(V(POT.x + rnd(-0.4, 0.4), 0.9, POT.z + rnd(-0.3, 0.3)), 0.2, 0.25);
          return;
        }
        const floats = d.pot.userData.floats;
        const n = kind === 'ginger' ? 3 : kind === 'garlic' ? 2 : 1;
        for (let i = 0; i < n; i++) {
          if (floats.children.length > 40) break;
          const o = kind === 'ginger' ? R.gingerSlice() : kind === 'garlic' ? R.garlicClove() : R.onionKnot();
          const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.6;
          o.position.set(Math.cos(a) * r, 1.4, Math.sin(a) * r);
          o.rotation.y = Math.random() * 3;
          floats.add(o);
          k.tween(420 + i * 80, (e) => { o.position.y = 1.4 * (1 - e) + Math.sin(Math.PI * e) * 0.2; }, ease.out);
        }
        k.puff(V(POT.x, 0.9, POT.z), 0.5, 0.4);
      },
      async dunk(d, ui) {
        if (this.phase !== 'drop') return;
        this.phase = 'moving';
        const { k } = d;
        const r0 = d.chicken.rotation.y;
        k.tween(600, (e) => { d.chicken.rotation.y = r0 + (0 - r0) * e; });
        await k.fly(d.chicken, V(POT.x, 0.3, POT.z), 600, 0.9);
        for (let i = 0; i < 8; i++) k.puff(V(POT.x, 0.8, POT.z), 1.4, 0.7);
        k.fly(d.board, V(-5, 0, 1.6), 550, 0.2).then(() => { d.board.visible = false; });
        this.phase = 'heat';
        d.simmering = true;
        // Real poaching time: just right is silky, too long goes rubbery, far too long and it is spoiled.
        const h = this.h = ui.heat({ food: 'chicken', kind: 'boil', ruin: 'overcooked and spoiled', cookS: 6, goodS: 4, overS: 3, objects: [d.chicken], action: 'Take it out' });
        ui.hint('Simmering. Take it out when it is just right');
        k.tickers.add(this.tick = (dt, now) => this.simmer(d, dt, now));
        const how = await h.done;
        this.finish(d, ui, how);
      },
      simmer(d, dt, now) {
        const h = this.h;
        if (!h || h.state === 'off') return;
        if (h.level < 1) {
          const t = Math.min(1, h.level);
          const sk = d.chicken.userData.skin;
          lerpColor(sk, R.CR.raw, R.CR.poached, t);
          sk.roughness = 0.7 - 0.4 * t;
        }
        d.chicken.position.y = 0.3 + Math.sin(now / 160) * 0.025;
        d.chicken.rotation.z = Math.sin(now / 230) * 0.03;
        if (Math.random() < 0.3) {
          const a = Math.random() * Math.PI * 2;
          d.k.puff(V(POT.x + Math.cos(a) * 0.8, 1.0, POT.z + Math.sin(a) * 0.6), 0.3, 0.75);
        }
      },
      finish(d, ui, how) {
        this.phase = 'done';
        d.simmering = false;
        d.k.tickers.delete(this.tick);
        d.poachHow = how;
        d.chicken.rotation.z = 0;
        const s = this.salt.verdict();
        if (s === 'little') ui.flaw(d.salt ? 'Not much salt: a bit bland' : 'No salt in the broth: a bit bland');
        if (s === 'much') ui.flaw('Too much salt: salty chicken');
        ui.choicesDone();
        d.k.fly(d.chicken, V(POT.x, 0.75, POT.z), 400, 0.1);
        for (let i = 0; i < 10; i++) d.k.puff(V(POT.x, 0.9, POT.z), 1.6, 1.1);
        ui.next();
      },
      // Tilting the phone slides the chicken off the board and over the pot, a bit at a time.
      tilt(d, t, ui) {
        if (this.phase !== 'drop' || this.drag) return;
        const a = Math.min(1, Math.max(0, (Math.hypot(t.x, t.y) - 0.1) / 0.5));
        const from = V(START.x, 0.1, START.z), to = V(POT.x, 0.9, POT.z);
        d.chicken.position.lerpVectors(from, to, a);
        d.chicken.position.y += Math.sin(Math.PI * a) * 0.5;
        if (a >= 0.95) this.dunk(d, ui);
      },
      down(d, e) {
        if (this.phase !== 'drop') return;
        const hit = d.k.pick(e, [d.chicken, d.board]);
        this.drag = { x: e.clientX, y: e.clientY, moved: false, hit: !!hit };
      },
      move(d, e) {
        const g = this.drag;
        if (this.phase !== 'drop' || !g || !g.hit) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
        if (!g.moved) return;
        const p = d.k.point(e, 0.8);
        d.chicken.position.set(p.x, 0.8, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (this.phase !== 'drop' || !g) return;
        if (!g.hit) return;
        if (!g.moved || flat(d.chicken.position, POT) < d.pot.userData.r + 0.4) this.dunk(d, ui);
        else d.k.fly(d.chicken, V(START.x, 0.1, START.z), 350, 0.3);
      },
      // A flick up lifts the chicken out of the pot.
      flick(d, v) { if (this.phase === 'heat' && v.vy < -400) this.h.takeOff(); },
      // Ginger, spring onion and the right pinch of salt, then into the pot.
      async skip(d, ui) {
        this.drag = null;
        if (this.phase !== 'drop') return;
        if (!Object.keys(d.broth).some((x) => x !== 'salt')) for (const id of ['crb-ginger', 'crb-onion']) { this.add(d, id); await wait(120); }
        while (d.salt < 0.3) { this.add(d, 'crb-salt'); await wait(120); }
        await this.dunk(d, ui);
      },
      end(d) { d.simmering = false; }
    },
    {
      title: 'Ice bath',
      hint: 'Drag the chicken into the ice water',
      async start(d, ui) {
        this.phase = 'intro';
        this.drag = null;
        this.chill = 0;
        d.silky = 0;
        d.ice = R.iceBowl(1.0);
        d.ice.position.copy(START);
        d.ice.scale.setScalar(0.001);
        d.k.stage.add(d.ice);
        ui.choices([{ id: 'cr-noice', name: 'Skip the ice bath', swatch: '#BFD9DF' }], () => this.noIce(d, ui));
        await pop(d.k, d.ice, 1, 450);
        if (this.phase === 'intro') this.phase = 'drop';
      },
      async plunge(d, ui) {
        if (this.phase !== 'drop' && this.phase !== 'intro') return;
        this.phase = 'moving';
        ui.choicesDone();
        const { k } = d;
        await k.fly(d.chicken, V(START.x, 0.18, START.z), 650, 1.3);
        // A shiver: the chicken shudders, the ice knocks about and cold steam rises.
        for (let i = 0; i < 10; i++) k.puff(V(START.x, 0.7, START.z), 1.4, 0.55);
        this.phase = 'chill';
        this.a = ui.amount({ label: 'In the ice', ideal: [0.45, 1.0] });
        ui.hint('Tap to lift it out when the skin is firm and silky');
        // The skin tightens and turns glossy the longer it sits in the cold.
        this.skins = [];
        d.chicken.traverse((m) => { if (m.isMesh) this.skins.push({ m, r: m.material.roughness }); });
        const cubes = d.ice.userData.ice.children;
        k.tickers.add(this.tick = (dt, now) => {
          if (this.phase !== 'chill') return;
          this.chill += dt / 5;
          this.a.set(this.chill);
          const t = Math.min(1, this.chill / 0.6);
          for (const x of this.skins) x.m.material.roughness = x.r * (1 - 0.6 * t);
          const amp = Math.max(0, 0.05 - this.chill * 0.08);
          d.chicken.position.x = START.x + Math.sin(now / 18) * amp;
          cubes.forEach((c, i) => { c.position.y = c.userData.home.y + Math.abs(Math.sin(now / 300 + i)) * 0.03; });
          if (Math.random() < dt * 3) k.puff(V(START.x, 0.7, START.z), 0.8, 0.4);
        });
      },
      async takeOut(d, ui) {
        if (this.phase !== 'chill') return;
        this.phase = 'done';
        d.k.tickers.delete(this.tick);
        d.chicken.position.x = START.x;
        const w = this.a.verdict();
        d.silky = Math.min(1, this.chill / 0.45);
        if (this.chill < 0.12) ui.flaw('No ice bath: the skin is not silky');
        else if (w === 'little') ui.flaw('Short ice bath: the skin is not so silky');
        else if (w === 'much') ui.flaw('Too long in the ice: the chicken went cold');
        await d.k.fly(d.chicken, V(START.x, 0.75, START.z), 400, 0.1);
        await this.away(d, ui);
      },
      async noIce(d, ui) {
        if (this.phase !== 'drop' && this.phase !== 'intro') return;
        this.phase = 'done';
        ui.choicesDone();
        ui.flaw('No ice bath: the skin is not silky');
        await this.away(d, ui);
      },
      // Out of the pot's way: the broth is done.
      async away(d, ui) {
        await d.k.fly(d.pot, V(5, 0, -1.4), 600, 0.2);
        d.pot.visible = false;
        ui.next();
      },
      down(d, e, ui) {
        if (this.phase === 'chill') { this.takeOut(d, ui); return; }
        if (this.phase !== 'drop' && this.phase !== 'intro') return;
        const hit = d.k.pick(e, [d.chicken, d.pot]);
        this.drag = { x: e.clientX, y: e.clientY, moved: false, hit: !!hit };
      },
      move(d, e) {
        const g = this.drag;
        if (this.phase !== 'drop' || !g || !g.hit) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
        if (!g.moved) return;
        const p = d.k.point(e, 1.0);
        d.chicken.position.set(p.x, 1.0, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (this.phase !== 'drop' || !g || !g.hit) return;
        if (!g.moved || flat(d.chicken.position, START) < 1.4) this.plunge(d, ui);
        else d.k.fly(d.chicken, V(POT.x, 0.75, POT.z), 350, 0.3);
      },
      // Into the ice for just the right time, then out.
      async skip(d, ui) {
        this.drag = null;
        while (this.phase === 'intro') await wait(80);
        if (this.phase === 'drop') await this.plunge(d, ui);
        while (this.phase === 'chill' && this.chill < 0.7) await wait(80);
        this.takeOut(d, ui);
      },
      end(d) { this.phase = 'done'; if (this.tick) d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Fry the rice',
      hint: 'Add garlic or shallots if you like, and keep stirring',
      async start(d, ui) {
        const { k } = d;
        this.last = null;
        this.h = null;
        this.stirTot = 0;
        this.fresh = false;
        d.riceAdds = {};
        k.fly(d.ice, V(-1.7, 0, 1.7), 600, 0.3);
        k.fly(d.chicken, V(-1.7, 0.1, 1.7), 600, 0.3);
        k.tween(600, (e) => { d.ice.scale.setScalar(1 - 0.4 * e); d.chicken.scale.setScalar(CHICKEN_S * (1 - 0.4 * e)); });
        d.rice = R.ricePot(1.05);
        d.rice.position.copy(RICEPOT);
        d.rice.scale.setScalar(0.001);
        d.rice.userData.riceMat.userData.share = 'rice';
        d.riceExtras = new THREE.Group();
        d.rice.userData.spin.add(d.riceExtras);
        k.stage.add(d.rice);
        ui.choices(AROMATICS, (id) => this.add(d, id));
        await pop(k, d.rice, 1.2, 500);
        // The rice fries in the hot chicken fat whether or not it is stirred; stirring keeps it from catching.
        const h = this.h = ui.heat({ food: 'rice', kind: 'burn', ruin: 'burnt', cookS: 4, goodS: 3.5, overS: 2.5, objects: [d.rice], action: 'Done frying', look: (t) => this.look(d, t) });
        k.tickers.add(this.tick = () => this.fry(d));
        const how = await h.done;
        d.k.tickers.delete(this.tick);
        d.fryHow = how;
        if (this.stirTot < Math.PI * 2) ui.flaw('Hardly stirred: some rice caught on the bottom');
        ui.choicesDone();
        for (let i = 0; i < 6; i++) k.puff(V(RICEPOT.x, 0.9, RICEPOT.z), 1.3, 0.9);
        ui.next();
      },
      add(d, id) {
        const kind = id.slice(4);
        d.riceAdds[kind] = (d.riceAdds[kind] || 0) + 1;
        const { k } = d;
        let o;
        if (kind === 'pandan') {
          o = R.pandan();
          o.scale.setScalar(0.9);
          o.rotation.y = Math.random() * 3;
          o.position.y = 1.6;
          d.riceExtras.add(o);
          k.tween(500, (e) => { o.position.y = 0.6 + 1.0 * (1 - e); }, ease.out);
        } else {
          o = R.riceBits(kind, 12, 0.78);
          o.position.y = 0.9;
          d.riceExtras.add(o);
          k.tween(380, (e) => { o.position.y = 0.9 * (1 - e); }, ease.out);
        }
        k.puff(V(RICEPOT.x, 0.9, RICEPOT.z), 0.6, 0.45);
      },
      fry(d) {
        const h = this.h;
        // The heat gives each piece its own material once cooked: keep the rice on one shared one.
        if (h.mats && !this.fresh) { this.fresh = true; reshare(d.rice, { rice: d.rice.userData.riceMat }); }
        if (h.level < 1) {
          const t = h.level, m = d.rice.userData.riceMat;
          lerpColor(m, R.CR.rice, R.CR.golden, t);
          m.roughness = 0.85 - 0.45 * t;
          m.emissive.setHex(0x2A1A00).multiplyScalar(t);
        }
      },
      // Overfried: the grains and the bits go dark.
      look(d, t) {
        const m = d.rice.userData.riceMat;
        lerpColor(m, R.CR.golden, 0x3A2010, t * 0.85);
        m.emissive.setHex(0x2A1A00).multiplyScalar(1 - t);
        d.riceExtras.traverse((o) => {
          if (!o.isMesh) return;
          o.userData.c0 = o.userData.c0 || o.material.color.getHex();
          lerpColor(o.material, o.userData.c0, 0x2A1508, t * 0.8);
        });
      },
      stirred(d, da) {
        this.stirTot += Math.abs(da);
        d.rice.userData.spin.rotation.y -= da;
        if (Math.random() < 0.15) d.k.puff(V(RICEPOT.x, 0.9, RICEPOT.z), 1.2, 0.6);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.6); return Math.atan2(p.z - RICEPOT.z, p.x - RICEPOT.x); },
      down(d, e) { this.last = this.angleAt(d, e); },
      move(d, e) {
        if (this.last == null || !this.h) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        if (Math.abs(da) > 0.004) this.stirred(d, da);
      },
      up() { this.last = null; },
      // Two fingers turning like a dial stir the rice too.
      twist(d, da) { if (this.h) this.stirred(d, da); },
      end(d) { if (this.tick) d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Cook the rice',
      hint: 'Press and hold to pour in the stock, then put the lid on',
      hintTilt: 'Tilt the phone or press and hold to pour in the stock, then put the lid on',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'intro';
        this.held = false; this.auto = false; this.tiltOn = false; this.lean = 0;
        this.h = null;
        d.stock = 0;
        d.riceStyle = 'right';
        this.water = d.rice.userData.water;
        this.drops = [];
        d.jug = R.jug();
        this.rest = V(1.6, 0, 0.5);
        d.jug.position.copy(this.rest);
        d.jug.scale.setScalar(0.001);
        k.stage.add(d.jug);
        this.a = ui.amount({ label: 'Stock', ideal: [0.45, 0.75] });
        ui.choices([{ id: 'cr-lid', name: 'Lid on', swatch: '#8A4529', make: () => R.riceLid(0.6) }], () => this.lid(d, ui));
        await pop(k, d.jug, 1.25, 450);
        this.phase = 'pour';
        k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      level(v) { return 0.53 + 0.1 * v; },
      pourTick(d, ui, dt) {
        const on = this.phase === 'pour' && (this.held || this.auto || this.tiltOn);
        this.lean += ((on ? 1 : 0) - this.lean) * Math.min(1, dt * 7);
        const t = this.lean;
        const over = V(RICEPOT.x + 0.9, 1.5, RICEPOT.z + 0.1);
        d.jug.position.lerpVectors(this.rest, over, t);
        d.jug.rotation.z = 1.1 * t;
        if (on && t > 0.75) {
          d.stock += dt / 2.6;
          this.a.set(d.stock);
          if (Math.random() < 0.8) this.dropAt(d, d.jug.localToWorld(V(-0.36, 0.42, 0)));
          this.water.visible = true;
          // Far too much and it slops over the rim.
          const y = this.level(d.stock);
          this.water.position.y = Math.min(0.665, y);
          if (y > 0.665 && Math.random() < dt * 8) d.k.puff(V(RICEPOT.x + rnd(-1, 1), 0.7, RICEPOT.z + 1.0), 0.3, 0.4, 0xF0DFA8);
        }
        for (const dr of this.drops) {
          if (!dr.visible) continue;
          dr.userData.vy -= 9 * dt;
          dr.position.y += dr.userData.vy * dt;
          if (dr.position.y < 0.75) dr.visible = false;
        }
      },
      dropAt(d, at) {
        let dr = this.drops.find((x) => !x.visible);
        if (!dr) { dr = R.drop(); dr.material = dr.material.clone(); dr.material.color.setHex(0xE7CF8E); d.k.stage.add(dr); this.drops.push(dr); }
        dr.position.set(at.x + (Math.random() - 0.5) * 0.06, at.y, at.z + (Math.random() - 0.5) * 0.2);
        dr.userData.vy = -0.5;
        dr.visible = true;
      },
      async lid(d, ui) {
        if (this.phase !== 'pour') return;
        if (d.stock <= 0) { ui.hint('Pour in some stock first'); return; }
        const { k } = d;
        this.phase = 'cook';
        this.held = this.auto = false;
        ui.choicesDone();
        for (const dr of this.drops) dr.visible = false;
        k.fly(d.jug, V(4.6, 0, 0.5), 500, 0.3).then(() => { d.jug.visible = false; });
        d.lid = R.riceLid(1.05 * 0.98);
        d.lid.position.set(0, 2.2, 0);
        d.rice.add(d.lid);
        await k.fly(d.lid, V(0, 0.66, 0), 450, 0, ease.out);
        // Hardly any stock and it catches on the bottom quickly.
        const dry = d.stock < 0.2;
        const y0 = this.water.position.y;
        const h = this.h = ui.heat({ food: 'rice', kind: 'burn', ruin: 'burnt', cookS: 5, goodS: dry ? 2 : 3.5, overS: dry ? 1.5 : 2.5, objects: [d.rice], action: 'Off the heat', look: (t) => {
          lerpColor(d.rice.userData.riceMat, R.CR.golden, 0x4A2A12, t * 0.7);
          if (!d.crust) { d.crust = R.crust(); d.rice.add(d.crust); }
          d.crust.material.color.setHex(0x5A3014).lerp(new THREE.Color(0x140A04), t);
        } });
        let fresh = false;
        const left = Math.max(0, d.stock - 0.8);
        k.tickers.add(this.cookTick = (dt) => {
          if (h.mats && !fresh) { fresh = true; reshare(d.rice, { rice: d.rice.userData.riceMat }); }
          // The rice soaks up the stock; any extra stays sloshing on top.
          const t = Math.min(1, h.level);
          this.water.position.y = y0 + (this.level(left) - y0) * t;
          this.water.visible = t < 1 || left > 0.02;
          if (Math.random() < dt * 4) k.puff(V(RICEPOT.x + rnd(-0.8, 0.8), 1.0, RICEPOT.z + rnd(-0.6, 0.6)), 0.4, 0.5);
        });
        const how = await h.done;
        k.tickers.delete(this.cookTick);
        await k.fly(d.lid, V(-0.4, 2.2, -1.2), 380, 0.4);
        d.lid.visible = false;
        for (let i = 0; i < 10; i++) k.puff(V(RICEPOT.x, 0.9, RICEPOT.z), 1.3, 0.9);
        this.cooked(d, ui, how);
      },
      // What the stock did to the rice shows now.
      cooked(d, ui, how) {
        const m = d.rice.userData.riceMat;
        const w = this.a.verdict();
        if (d.stock > 1.1) {
          d.riceStyle = 'mush';
          m.color.setHex(0xF4F0E2);
          m.roughness = 0.2;
          d.rice.userData.spin.scale.set(1, 0.4, 1);
          ui.ruin({ title: 'The rice turned to mush', hint: 'Far too much stock. Throw it in the bin and start again', objects: [d.rice] });
          return;
        }
        this.water.visible = false;
        if (w === 'much') {
          d.riceStyle = 'mushy';
          ui.flaw('Too much stock: soft, mushy rice');
          m.color.lerp(new THREE.Color(0xF6F1E0), 0.55);
          m.roughness = 0.22;
          d.rice.userData.spin.scale.set(1, 0.55, 1);
          d.rice.userData.bed.scale.y = 1.6;
        } else if (w === 'little') {
          d.riceStyle = 'hard';
          ui.flaw(d.stock < 0.2 ? 'Hardly any stock: hard rice, burnt at the bottom' : 'Not enough stock: hard, dry rice');
          m.roughness = 0.95;
          m.emissive.setHex(0);
          lerpColor(m, m.color.getHex(), 0xC9A05A, 0.35);
          if (d.stock < 0.2 && !d.crust) { d.crust = R.crust(); d.rice.add(d.crust); }
        } else if (how === 'perfect') {
          m.roughness = 0.38;
          m.emissive.setHex(0x2A1A00);
        }
        ui.next();
      },
      tilt(d, t) { this.tiltOn = Math.hypot(t.x, t.y) > 0.35; },
      down() { if (this.phase === 'pour') this.held = true; },
      up() { this.held = false; },
      // Pours the right amount of stock and puts the lid on; the cook still takes it off the heat.
      async skip(d, ui) {
        while (this.phase === 'intro') await wait(80);
        if (this.phase !== 'pour') return;
        if (d.stock < 0.6) {
          this.auto = true;
          while (d.stock < 0.6 && this.phase === 'pour') await wait(50);
          this.auto = false;
        }
        await wait(300);
        this.lid(d, ui);
      },
      end(d) {
        this.held = this.auto = this.tiltOn = false;
        if (this.tick) d.k.tickers.delete(this.tick);
        for (const dr of this.drops || []) dr.visible = false;
      }
    },
    {
      title: 'Chop the chicken',
      hint: 'Swipe down across the chicken',
      async start(d) {
        const { k } = d;
        this.phase = 'intro';
        this.stroke = null;
        d.cuts = 0;
        k.fly(d.rice, V(1.7, 0, -1.75), 600, 0.3);
        k.tween(600, (e) => d.rice.scale.setScalar(1.2 - 0.6 * e));
        d.chopBoard = R.board(1.0);
        d.chopBoard.position.copy(BOARD);
        d.chopBoard.scale.setScalar(0.001);
        d.plate = M.plate(1.35);
        d.plate.position.copy(CHOP);
        d.plate.scale.setScalar(0.001);
        addCucumbers(d.plate);
        k.stage.add(d.chopBoard, d.plate);
        pop(k, d.plate, 1, 500);
        await pop(k, d.chopBoard, 1, 450);
        k.tween(600, (e) => d.chicken.scale.setScalar(CHICKEN_S * (0.6 + 0.4 * e)));
        k.fly(d.ice, V(-5, 0, 1.6), 600, 0.2).then(() => { d.ice.visible = false; });
        await k.fly(d.chicken, V(BOARD.x, 0.14, BOARD.z), 600, 1.0);
        d.cleaver = R.cleaver();
        d.cleaver.position.copy(this.cutAt(d, 0)).setY(1.1);
        d.cleaver.rotation.y = 0.9;
        d.cleaver.scale.setScalar(0.001);
        k.stage.add(d.cleaver);
        await pop(k, d.cleaver, 1);
        if (this.phase === 'intro') this.phase = 'cut';
      },
      // The chicken loses a slice from its right end with each cut; the left end stays put.
      left: BOARD.x - 1.0 * CHICKEN_S,
      sx(i) { return CHICKEN_S * (1 - i * 0.14); },
      cutAt(d, i) { return V(this.left + 2.38 * this.sx(i) - 0.25, 0, BOARD.z); },
      async cut(d, ui) {
        if (this.phase !== 'cut' || this.busy || d.cuts >= SLICES) return;
        this.busy = true;
        const { k } = d;
        const i = d.cuts++;
        const at = this.cutAt(d, i);
        await k.fly(d.cleaver, V(at.x, 0.9, at.z), 140, 0);
        await k.fly(d.cleaver, V(at.x, 0.16, at.z), 120, 0, easeIn);
        k.puff(V(at.x, 0.3, at.z), 0.3, 0.35);
        // The chicken gets shorter, and a slice goes onto the plate.
        const sx = this.sx(i + 1);
        const s0 = d.chicken.scale.x, x0 = d.chicken.position.x;
        const last = i + 1 === SLICES;
        k.tween(220, (e) => {
          const s = s0 + ((last ? 0.001 : sx) - s0) * e;
          d.chicken.scale.x = s;
          d.chicken.position.x = x0 + ((this.left + 1.0 * sx) - x0) * e;
          if (last) d.chicken.scale.setScalar(Math.max(0.001, CHICKEN_S * (1 - e)));
        });
        const sl = R.slice();
        sl.userData.skinMat.color.setHex(d.poachHow === 'over' ? 0xDCD3BE : R.CR.poached);
        sl.userData.skinMat.roughness = 0.62 - 0.4 * (d.silky || 0);
        sl.position.set(at.x + 0.1, 0.18, at.z);
        sl.rotation.y = 0;
        k.stage.add(sl);
        d.slices.push(sl);
        ui.progress(d.cuts / SLICES);
        const spot = sliceSpot(i);
        const dest = d.plate.localToWorld(spot.pos.clone());
        k.fly(d.cleaver, V(at.x - 0.1, 1.0, at.z), 200, 0);
        k.tween(500, (e) => { sl.rotation.y = spot.rot * e; sl.rotation.z = spot.tilt * e; });
        k.fly(sl, dest, 500, 0.9).then(() => {
          d.plate.attach(sl);
          if (d.slices.every((x) => x.parent === d.plate) && d.cuts === SLICES && !this.finished) {
            this.finished = true;
            d.chicken.visible = false;
            ui.next();
          }
        });
        await wait(80);
        this.busy = false;
      },
      down(d, e) {
        const p = d.k.point(e, 0.3);
        this.stroke = { x: e.clientX, y: e.clientY, near: flat(p, BOARD) < 1.5, done: false };
      },
      move(d, e, ui) {
        const s = this.stroke;
        if (!s || s.done || !s.near) return;
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 36) { s.done = true; this.cut(d, ui); }
      },
      up(d, e, ui) {
        const s = this.stroke;
        this.stroke = null;
        if (s && !s.done) this.cut(d, ui);
      },
      async skip(d, ui) {
        while (this.phase === 'intro') await wait(100);
        while (d.cuts < SLICES) {
          if (!this.busy) await this.cut(d, ui);
          await wait(60);
        }
      },
      end() { this.phase = 'done'; this.finished = false; this.busy = false; }
    },
    {
      title: 'Sauce and toppings',
      hint: 'Press and hold to drizzle soy and sesame oil, then pick your toppings',
      hintTilt: 'Tilt the phone to drizzle soy and sesame oil, then pick your toppings',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'intro';
        this.held = false;
        this.auto = false;
        this.tiltOn = false;
        this.lean = 0;
        d.soy = 0;
        d.tops = {};
        k.fly(d.cleaver, V(-5, 0.3, -0.8), 550, 0.4).then(() => { d.cleaver.visible = false; });
        k.fly(d.chopBoard, V(-5, 0, -0.6), 600, 0.2).then(() => { d.chopBoard.visible = false; });
        k.fly(d.plate, PLATE, 650, 0.3);
        d.pool = R.soyPool();
        d.plate.add(d.pool);
        d.jug = R.jug();
        this.rest = V(1.75, 0, -0.35);
        d.jug.position.copy(this.rest);
        d.jug.scale.setScalar(0.001);
        k.stage.add(d.jug);
        this.drops = [];
        this.a = ui.amount({ label: 'Soy and sesame oil', ideal: [0.35, 0.75] });
        ui.choices(TOPS, (id) => (id === 'crt-done' ? this.finish(d, ui) : this.sprinkle(d, id.slice(4))));
        await pop(k, d.jug, 1.25, 450);
        this.phase = 'pour';
        k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
      },
      // The jug tips over the plate and sweeps along the slices, back and forth for as long as it pours.
      pourTick(d, dt) {
        const on = this.phase === 'pour' && (this.held || this.auto || this.tiltOn);
        this.lean += ((on ? 1 : 0) - this.lean) * Math.min(1, dt * 7);
        const t = this.lean;
        const sweep = PLATE.x + 0.7 * Math.cos(Math.PI * d.soy / 0.5);
        d.jug.position.lerpVectors(this.rest, V(sweep + 0.55, 0.95, PLATE.z - 0.1), t);
        d.jug.rotation.z = 1.05 * t;
        if (on && t > 0.75) {
          d.soy += dt / 2.4;
          this.a.set(d.soy);
          if (Math.random() < 0.7) this.dropAt(d, d.jug.localToWorld(V(-0.36, 0.42, 0)));
          for (const sl of d.slices) {
            if (!sl.userData.glazed && Math.abs(sl.getWorldPosition(V(0, 0, 0)).x - sweep) < 0.2) this.glaze(d, sl);
          }
          // Past what the chicken can hold, it pools on the plate.
          if (d.soy > 0.6) d.pool.scale.setScalar(Math.min(1.2, 0.25 + (d.soy - 0.6) * 1.6));
        }
        for (const dr of this.drops) {
          if (!dr.visible) continue;
          dr.userData.vy -= 9 * dt;
          dr.position.y += dr.userData.vy * dt;
          if (dr.position.y < 0.2) dr.visible = false;
        }
      },
      dropAt(d, at) {
        let dr = this.drops.find((x) => !x.visible);
        if (!dr) { dr = R.drop(); d.k.stage.add(dr); this.drops.push(dr); }
        dr.position.set(at.x + (Math.random() - 0.5) * 0.06, at.y, at.z + (Math.random() - 0.5) * 0.25);
        dr.userData.vy = -0.5;
        dr.visible = true;
      },
      glaze(d, sl) {
        sl.userData.glazed = true;
        const m = sl.userData.skinMat;
        const c0 = m.color.getHex(), r0 = m.roughness;
        d.k.tween(500, (e) => {
          lerpColor(m, c0, R.CR.glazed, e);
          m.roughness = r0 + (0.12 - r0) * e;
        }, ease.out);
      },
      // Each tap scatters a little more of that topping over every slice.
      sprinkle(d, kind) {
        d.tops[kind] = (d.tops[kind] || 0) + 1;
        d.slices.forEach((sl, i) => {
          if (sl.children.length > 30) return;
          const top = R.sliceTop(kind, kind === 'sesame' ? 5 : 2);
          sl.add(top);
          top.position.y = 0.8;
          d.k.tween(380 + i * 40, (e) => { top.position.y = 0.8 * (1 - e); }, easeIn);
        });
      },
      async finish(d, ui) {
        if (this.phase !== 'pour') return;
        this.phase = 'done';
        this.held = this.auto = false;
        const w = this.a.verdict();
        if (w === 'little') ui.flaw(d.soy ? 'Not much sauce: a bit plain' : 'No sauce on the chicken: a bit plain');
        if (w === 'much') ui.flaw('Too much soy: a bit salty');
        d.k.tickers.delete(this.tick);
        for (const dr of this.drops) dr.visible = false;
        ui.choicesDone();
        await d.k.fly(d.jug, V(4.5, 0, -0.5), 500, 0.3);
        d.jug.visible = false;
        ui.next();
      },
      tilt(d, t) { this.tiltOn = Math.hypot(t.x, t.y) > 0.35; },
      down() { this.held = true; },
      up() { this.held = false; },
      // The right drizzle, then sesame and spring onion.
      async skip(d, ui) {
        while (this.phase === 'intro') await wait(100);
        if (this.phase !== 'pour') return;
        this.auto = true;
        while (d.soy < 0.55 && this.phase === 'pour') await wait(50);
        this.auto = false;
        this.sprinkle(d, 'sesame');
        this.sprinkle(d, 'onion');
        await wait(500);
        this.finish(d, ui);
      },
      end() { this.held = false; this.auto = false; this.tiltOn = false; }
    },
    {
      title: 'Three sauces',
      hint: 'Pinch to squeeze in each sauce, or tap a dish',
      async start(d) {
        const { k } = d;
        this.filled = 0;
        this.finished = false;
        this.two = false;
        this.lock = false;
        k.fly(d.rice, V(5, 0, -1.8), 600, 0.3).then(() => { d.rice.visible = false; });
        d.riceBowl = R.riceBowl(d.rice.userData.riceMat);
        d.riceBowl.position.copy(RICE);
        d.riceBowl.scale.setScalar(0.001);
        // The bowl shows how the rice turned out: mushy rice slumps, and the aromatics come along.
        const dome = d.riceBowl.userData.dome;
        if (d.riceStyle === 'mushy') dome.scale.set(1.08, 0.72, 1.08);
        for (const kind of Object.keys(d.riceAdds || {})) {
          if (kind === 'pandan') continue;
          const bits = R.riceBits(kind, 6 + 3 * Math.min(4, d.riceAdds[kind]), 0.3);
          bits.position.y = -0.27;
          if (d.fryHow === 'over') bits.userData.mat.color.lerp(new THREE.Color(0x2A1508), 0.5);
          dome.add(bits);
        }
        k.stage.add(d.riceBowl);
        pop(k, d.riceBowl, 1, 500);
        sauceSet(k, d, false, 0.001);
        for (const s of d.sauces) s.userData.amt = 0;
        for (const s of d.sauces) { pop(k, s, 1.15, 420); await wait(90); }
      },
      amount(s, a) {
        s.userData.amt = a;
        const f = s.userData.fill;
        f.visible = a > 0;
        f.scale.setScalar(Math.max(0.001, 0.25 + 0.75 * a));
      },
      done(d, s, ui) {
        this.filled++;
        ui.progress(this.filled / 3);
        ui.hint(s.userData.label);
        d.k.puff(V(s.position.x, 0.3, s.position.z), 0.2, 0.3);
        if (this.filled === 3 && !this.finished) {
          this.finished = true;
          wait(700).then(() => ui.next());
        }
      },
      // A tap fills a whole dish at once.
      async fill(d, s, ui) {
        if (s.userData.filled) return;
        s.userData.filled = true;
        const f = s.userData.fill;
        const a0 = s.userData.amt;
        f.position.y = 0.4;
        await d.k.tween(450, (e) => { this.amount(s, a0 + (1 - a0) * e); f.position.y = 0.4 * (1 - e); }, ease.back);
        this.done(d, s, ui);
      },
      // Pinching in squeezes sauce into the next empty dish, a little at a time.
      pinch(d, ratio, ui) {
        if (ratio >= 1 || this.lock) return;
        const s = d.sauces.find((x) => !x.userData.filled);
        if (!s) return;
        const a = Math.min(1, s.userData.amt + (1 - ratio) * 2.4);
        this.amount(s, a);
        // One dish per squeeze: lift the fingers to start the next.
        if (a >= 1) { s.userData.filled = true; this.lock = true; this.done(d, s, ui); }
      },
      twoDown() { this.two = true; clearTimeout(this.pending); },
      twoUp() { this.two = false; this.lock = false; },
      down(d, e) { this.at = d.k.point(e, 0.1); },
      up(d, e, ui) {
        if (this.two || !this.at) return;
        const p = this.at;
        this.at = null;
        let best = null, bd = 1.3;
        for (const s of d.sauces) {
          if (s.userData.filled) continue;
          const dist = flat(p, s.position);
          if (dist < bd) { bd = dist; best = s; }
        }
        // Wait a moment: a second finger landing turns this into a pinch instead.
        if (best) this.pending = setTimeout(() => this.fill(d, best, ui), 60);
      },
      async skip(d, ui) {
        for (const s of d.sauces.filter((x) => !x.userData.filled)) { this.fill(d, s, ui); await wait(150); }
      },
      end() { clearTimeout(this.pending); }
    }
  ],

  // The table once cooking is done: a bowl of soup, chopsticks and a spoon, and gentle steam.
  async serve(d) {
    const { k } = d;
    d.soup = R.soupBowl();
    d.soup.position.copy(SOUP);
    d.soup.scale.setScalar(0.001);
    this.utensils(d);
    d.sticks.scale.setScalar(0.001);
    d.spoon.scale.setScalar(0.001);
    k.stage.add(d.soup, d.sticks, d.spoon);
    pop(k, d.soup, 1, 450);
    await wait(120);
    pop(k, d.spoon, 1);
    await pop(k, d.sticks, 1);
    this.steam(d);
  },

  utensils(d) {
    d.sticks = M.chopsticks();
    d.sticks.position.set(-1.85, 0.02, 1.55);
    d.sticks.rotation.y = 1.1;
    d.spoon = R.spoon();
    d.spoon.position.set(1.95, 0, 0.35);
    d.spoon.rotation.y = -Math.PI / 2;
  },

  steam(d) {
    d.ticker = (dt) => {
      if (Math.random() < dt * 2.2) d.k.puff(V(SOUP.x, 0.5, SOUP.z), 0.6, 0.6);
      if (Math.random() < dt * 1.4) d.k.puff(V(RICE.x, 0.7, RICE.z), 0.6, 0.6);
    };
    d.k.tickers.add(d.ticker);
  },

  // Everything cooked and on the table at once, for someone opening a gift.
  setupServed(k) {
    const d = { k, slices: [] };
    d.plate = M.plate(1.35);
    d.plate.position.copy(PLATE);
    addCucumbers(d.plate);
    k.stage.add(d.plate);
    for (let i = 0; i < SLICES; i++) {
      const sl = R.slice();
      const s = sliceSpot(i);
      sl.position.copy(s.pos);
      sl.rotation.set(0, s.rot, s.tilt);
      sl.userData.glazed = true;
      sl.userData.skinMat.color.setHex(R.CR.glazed);
      sl.userData.skinMat.roughness = 0.12;
      sl.userData.top.visible = true;
      d.plate.add(sl);
      d.slices.push(sl);
    }
    d.riceBowl = R.riceBowl();
    d.riceBowl.userData.riceMat.emissive.setHex(0x2A1A00);
    d.riceBowl.position.copy(RICE);
    k.stage.add(d.riceBowl);
    sauceSet(k, d, true, 1.15);
    d.soup = R.soupBowl();
    d.soup.position.copy(SOUP);
    this.utensils(d);
    k.stage.add(d.soup, d.sticks, d.spoon);
    return d;
  },

  // The plate goes under a silver cloche, tied with string and a red bow.
  async wrap(d, instant = false) {
    const { k } = d;
    if (d.ticker) k.tickers.delete(d.ticker);
    d.cloche = d.cloche || R.cloche();
    d.string = d.string || R.clocheString();
    d.cloche.visible = d.string.visible = true;
    d.cloche.position.set(PLATE.x, 0.02, PLATE.z);
    d.string.position.set(PLATE.x, 0.02, PLATE.z);
    k.stage.add(d.cloche, d.string);
    if (instant) { d.string.scale.setScalar(1); return; }
    d.string.scale.setScalar(0.001);
    d.cloche.position.y = 2.6;
    await k.fly(d.cloche, V(PLATE.x, 0.02, PLATE.z), 650, 0, ease.out);
    await k.tween(500, (e) => d.string.scale.set(Math.max(0.001, e), Math.max(0.001, e), Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    const { k } = d;
    await k.tween(400, (e) => d.string.scale.setScalar(Math.max(0.001, 1 - e)));
    d.string.visible = false;
    for (let i = 0; i < 12; i++) k.puff(V(PLATE.x, 0.7, PLATE.z), 1.8, 1.1);
    await k.fly(d.cloche, V(3.6, 0.3, -0.9), 700, 1.6);
    d.cloche.visible = false;
    this.steam(d);
  },

  eatables(d) { return d.slices.filter((x) => x.visible && !x.userData.eaten); },

  // Chopsticks lift a slice, press it onto the rice, dip it in the next sauce, and up it goes.
  async bite(d, sl) {
    const { k } = d;
    sl.userData.eaten = true;
    const n = d.slices.filter((x) => x.userData.eaten).length;
    k.stage.attach(sl);
    const sticks = d.sticks;
    const home = sticks.position.clone(), r0 = sticks.rotation.y;
    const tip = (p) => V(p.x + 0.85, p.y + 0.35, p.z);
    await k.fly(sticks, tip(sl.position), 300, 0.4);
    const lift = V(sl.position.x, 0.8, sl.position.z);
    k.fly(sticks, tip(lift), 240, 0);
    await k.fly(sl, lift, 240, 0);
    // A little rice comes along.
    const onRice = V(RICE.x, 0.7, RICE.z);
    k.fly(sticks, tip(onRice), 380, 0.4);
    await k.fly(sl, onRice, 380, 0.4);
    const clump = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), d.riceBowl.userData.riceMat);
    clump.scale.set(1.3, 0.6, 2.2);
    clump.position.y = -0.04;
    clump.castShadow = true;
    sl.add(clump);
    const dome = d.riceBowl.userData.dome;
    const ds = Math.max(0.25, 1 - n * 0.12);
    const d0 = dome.scale.x;
    k.tween(300, (e) => { const s = d0 + (ds - d0) * e; dome.scale.set(s, s, s); dome.position.y = 0.3 - (1 - s) * 0.12; });
    // Dip in the sauces in turn.
    const dish = d.sauces[(n - 1) % 3];
    const dip = V(dish.position.x, 0.42, dish.position.z);
    k.fly(sticks, tip(dip), 400, 0.5);
    await k.fly(sl, dip, 400, 0.5);
    dish.userData.fill.scale.multiplyScalar(0.94);
    await wait(120);
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    k.fly(sticks, mouth.clone().add(V(0.85, 0.3, 0)), 420, 0.3);
    await k.fly(sl, mouth, 420, 0.3, easeIn);
    sl.visible = false;
    await k.fly(sticks, home, 350, 0.3);
    sticks.rotation.y = r0;
  }
};
