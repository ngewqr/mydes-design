// Hainanese chicken rice 海南鸡饭: poach a whole chicken, plunge it into ice water, fry the rice in
// chicken fat, chop the chicken over cucumber, drizzle soy and sesame, and set out the three sauces.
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
  blurb: 'Poach the chicken, fry the rice golden, three sauces on the side',
  color: '#8A5A12',
  piece: 'bite',
  ready: 'Chicken rice is ready',
  wrapHint: 'Under the cloche, tied with string',
  openHint: 'Tap the cloche to open it',

  setup(k) {
    const d = { k, slices: [] };
    d.pot = R.stockPot();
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
      hint: 'Drag the chicken into the pot',
      hintTilt: 'Tilt the phone forward to lower the chicken in',
      start(d, ui) {
        this.phase = 'drop'; this.drag = null; this.held = false; this.auto = false; d.poach = 0;
        // The sensors only wake up as the dish is chosen: show the tilt hint once they do.
        for (const ms of [400, 1200]) setTimeout(() => { if (this.phase === 'drop' && ui.tilting) ui.hint(this.hintTilt); }, ms);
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
        this.phase = 'hold';
        d.simmering = false;
        ui.hint('Press and hold to simmer');
        k.tickers.add(this.tick = (dt, now) => this.simmer(d, ui, dt, now));
      },
      simmer(d, ui, dt, now) {
        if (this.phase !== 'hold') return;
        const on = this.held || this.auto;
        d.simmering = on;
        if (!on) return;
        d.poach = Math.min(1, d.poach + dt / 2.8);
        ui.progress(d.poach);
        const sk = d.chicken.userData.skin;
        lerpColor(sk, R.CR.raw, R.CR.poached, d.poach);
        sk.roughness = 0.7 - 0.4 * d.poach;
        d.chicken.position.y = 0.3 + Math.sin(now / 160) * 0.025;
        d.chicken.rotation.z = Math.sin(now / 230) * 0.03;
        if (Math.random() < 0.45) {
          const a = Math.random() * Math.PI * 2;
          d.k.puff(V(POT.x + Math.cos(a) * 0.8, 1.0, POT.z + Math.sin(a) * 0.6), 0.3, 0.75);
        }
        if (d.poach >= 1) this.finish(d, ui);
      },
      finish(d, ui) {
        this.phase = 'done';
        d.simmering = false;
        d.k.tickers.delete(this.tick);
        d.chicken.rotation.z = 0;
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
      down(d, e, ui) {
        if (this.phase === 'drop') {
          const hit = d.k.pick(e, [d.chicken, d.board]);
          this.drag = { x: e.clientX, y: e.clientY, moved: false, hit: !!hit };
        } else if (this.phase === 'hold') this.held = true;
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
        this.held = false;
        const g = this.drag;
        this.drag = null;
        if (this.phase !== 'drop' || !g) return;
        if (!g.moved || flat(d.chicken.position, POT) < d.pot.userData.r + 0.4) this.dunk(d, ui);
        else d.k.fly(d.chicken, V(START.x, 0.1, START.z), 350, 0.3);
      },
      async skip(d, ui) {
        this.drag = null;
        if (this.phase === 'drop') await this.dunk(d, ui);
        this.auto = true;
      },
      end(d) { this.held = false; this.auto = false; d.simmering = false; }
    },
    {
      title: 'Ice bath',
      hint: 'Drag the chicken into the ice water',
      async start(d) {
        this.phase = 'intro';
        this.drag = null;
        d.ice = R.iceBowl(1.0);
        d.ice.position.copy(START);
        d.ice.scale.setScalar(0.001);
        d.k.stage.add(d.ice);
        await pop(d.k, d.ice, 1, 450);
        if (this.phase === 'intro') this.phase = 'drop';
      },
      async plunge(d, ui) {
        if (this.phase === 'moving' || this.phase === 'done') return;
        this.phase = 'moving';
        const { k } = d;
        await k.fly(d.chicken, V(START.x, 0.18, START.z), 650, 1.3);
        this.phase = 'done';
        ui.progress(0.5);
        // A shiver: the chicken shudders, the ice knocks about and cold steam rises.
        for (let i = 0; i < 10; i++) k.puff(V(START.x, 0.7, START.z), 1.4, 0.55);
        const cubes = d.ice.userData.ice.children;
        await k.tween(900, (e, raw) => {
          const amp = (1 - raw) * 0.06;
          d.chicken.position.x = START.x + Math.sin(raw * 70) * amp;
          d.chicken.rotation.y = Math.sin(raw * 55) * amp * 0.8;
          cubes.forEach((c, i) => { c.position.y = c.userData.home.y + Math.abs(Math.sin(raw * 18 + i)) * (1 - raw) * 0.12; });
          ui.progress(0.5 + 0.5 * raw);
        }, ease.linear);
        d.chicken.rotation.y = 0;
        // Out of the pot's way: the broth is done.
        await k.fly(d.pot, V(5, 0, -1.4), 600, 0.2);
        d.pot.visible = false;
        ui.next();
      },
      down(d, e) {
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
        if (this.phase !== 'drop' || !g) return;
        if (!g.moved || flat(d.chicken.position, START) < 1.4) this.plunge(d, ui);
        else d.k.fly(d.chicken, V(POT.x, 0.3, POT.z), 350, 0.3);
      },
      async skip(d, ui) { this.drag = null; await this.plunge(d, ui); }
    },
    {
      title: 'Cook the rice',
      hint: 'Stir in circles, or twist with two fingers',
      async start(d) {
        const { k } = d;
        this.last = null;
        this.done = false;
        d.stir = 0;
        k.fly(d.ice, V(-1.7, 0, 1.7), 600, 0.3);
        k.fly(d.chicken, V(-1.7, 0.1, 1.7), 600, 0.3);
        k.tween(600, (e) => { d.ice.scale.setScalar(1 - 0.4 * e); d.chicken.scale.setScalar(CHICKEN_S * (1 - 0.4 * e)); });
        d.rice = R.ricePot(1.05);
        d.rice.position.copy(RICEPOT);
        d.rice.scale.setScalar(0.001);
        k.stage.add(d.rice);
        await pop(k, d.rice, 1.2, 500);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.6); return Math.atan2(p.z - RICEPOT.z, p.x - RICEPOT.x); },
      apply(d, ui, da = 0) {
        const t = Math.min(1, d.stir);
        ui.progress(t);
        const m = d.rice.userData.riceMat;
        lerpColor(m, R.CR.rice, R.CR.golden, t);
        m.roughness = 0.85 - 0.5 * t;
        m.emissive.setHex(0x2A1A00).multiplyScalar(t);
        d.rice.userData.spin.rotation.y -= da;
        if (Math.random() < 0.15) d.k.puff(V(RICEPOT.x, 0.9, RICEPOT.z), 1.2, 0.6);
        if (t >= 1 && !this.done) { this.done = true; this.finish(d, ui); }
      },
      async finish(d, ui) {
        const { k } = d;
        d.pandan = R.pandan();
        d.pandan.scale.setScalar(0.9);
        d.rice.add(d.pandan);
        d.pandan.position.set(0, 1.6, 0);
        await k.fly(d.pandan, V(0, 0.6, 0), 500, 0.2, ease.out);
        for (let i = 0; i < 8; i++) k.puff(V(RICEPOT.x, 0.9, RICEPOT.z), 1.3, 0.9);
        ui.next();
      },
      down(d, e) { this.last = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.last == null || this.done) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui, da);
      },
      up() { this.last = null; },
      // Two fingers turning like a dial stir the rice too.
      twist(d, da, ui) {
        if (this.done) return;
        d.stir += Math.abs(da) / (Math.PI * 2 * 1.5);
        this.apply(d, ui, da);
      },
      async skip(d, ui) {
        if (this.done) return;
        const from = d.stir;
        await d.k.tween(1000, (e) => { if (!this.done) { d.stir = from + (1 - from) * e; this.apply(d, ui, 0.12); } });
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
        sl.userData.skinMat.color.setHex(R.CR.poached);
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
      title: 'Sauce and sesame',
      hint: 'Press and hold to drizzle',
      hintTilt: 'Tilt the phone to drizzle the sauce',
      async start(d) {
        const { k } = d;
        this.phase = 'intro';
        this.held = false;
        this.auto = false;
        this.tiltOn = false;
        this.pour = 0;
        this.sprinkle = 0;
        this.shakeAdd = 0;
        this.lean = 0;
        k.fly(d.cleaver, V(-5, 0.3, -0.8), 550, 0.4).then(() => { d.cleaver.visible = false; });
        k.fly(d.chopBoard, V(-5, 0, -0.6), 600, 0.2).then(() => { d.chopBoard.visible = false; });
        k.fly(d.plate, PLATE, 650, 0.3);
        d.jug = R.jug();
        this.rest = V(1.75, 0, -0.35);
        d.jug.position.copy(this.rest);
        d.jug.scale.setScalar(0.001);
        k.stage.add(d.jug);
        this.drops = [];
        await pop(k, d.jug, 1.25, 450);
        this.phase = 'pour';
        k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
      },
      // First the jug tips over the plate and sweeps along the slices; then sesame and spring onion.
      pourTick(d, dt) {
        const on = this.phase === 'pour' && (this.held || this.auto || this.tiltOn);
        this.lean += ((on ? 1 : 0) - this.lean) * Math.min(1, dt * 7);
        const t = this.lean;
        if (this.phase === 'pour') {
          const sweep = PLATE.x + 0.7 - 1.4 * this.pour;
          d.jug.position.lerpVectors(this.rest, V(sweep + 0.55, 0.95, PLATE.z - 0.1), t);
          d.jug.rotation.z = 1.05 * t;
          if (on && t > 0.75) {
            this.pour = Math.min(1, this.pour + dt / 2.4);
            this.ui.progress(this.pour * 0.6);
            if (Math.random() < 0.7) this.dropAt(d, d.jug.localToWorld(V(-0.36, 0.42, 0)));
            for (const sl of d.slices) {
              if (!sl.userData.glazed && sl.getWorldPosition(V(0, 0, 0)).x > sweep - 0.05) this.glaze(d, sl);
            }
            if (this.pour >= 1) this.toSprinkle(d);
          }
        }
        for (const dr of this.drops) {
          if (!dr.visible) continue;
          dr.userData.vy -= 9 * dt;
          dr.position.y += dr.userData.vy * dt;
          if (dr.position.y < 0.2) dr.visible = false;
        }
        if (this.phase === 'sprinkle') {
          let add = this.shakeAdd;
          this.shakeAdd = 0;
          if (this.held || this.auto) add += dt / 1.6;
          if (add > 0) this.sprinkleBy(d, add);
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
        d.k.tween(500, (e) => {
          lerpColor(m, R.CR.poached, R.CR.glazed, e);
          m.roughness = 0.45 - 0.33 * e;
        }, ease.out);
      },
      async toSprinkle(d) {
        this.phase = 'moving';
        for (const sl of d.slices) if (!sl.userData.glazed) this.glaze(d, sl);
        await d.k.fly(d.jug, V(4.5, 0, -0.5), 500, 0.3);
        d.jug.visible = false;
        this.phase = 'sprinkle';
        this.ui.hint(this.ui.tilting ? 'Shake the phone to sprinkle sesame' : 'Press and hold to sprinkle sesame');
      },
      // Each bit of shaking (or holding) lets the seeds and onion fall on one more slice.
      sprinkleBy(d, add) {
        this.sprinkle = Math.min(1, this.sprinkle + add);
        this.ui.progress(0.6 + 0.4 * this.sprinkle);
        const n = Math.min(SLICES, Math.ceil(this.sprinkle * SLICES - 0.001));
        d.slices.slice(0, n).forEach((sl) => {
          const top = sl.userData.top;
          if (top.visible) return;
          top.visible = true;
          d.k.tween(380, (e) => { top.position.y = 0.8 * (1 - e); top.scale.setScalar(Math.max(0.001, 0.4 + 0.6 * e)); }, easeIn);
        });
        if (this.sprinkle >= 1) this.finish(d);
      },
      async finish(d) {
        if (this.phase === 'done') return;
        this.phase = 'done';
        d.k.tickers.delete(this.tick);
        for (const dr of this.drops) dr.visible = false;
        await wait(600);
        this.ui.next();
      },
      tilt(d, t) { this.tiltOn = Math.hypot(t.x, t.y) > 0.35; },
      shake(d, s) { if (this.phase === 'sprinkle') this.shakeAdd += 0.15 * s; },
      down() { this.held = true; },
      up() { this.held = false; },
      async skip() {
        while (this.phase === 'intro') await wait(100);
        this.auto = true;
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
