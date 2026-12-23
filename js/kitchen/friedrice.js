// Fried rice 炒饭: chop the spring onion, scramble an egg in a hot wok, add as much rice and as many
// mix-ins as you like, toss it over the flames, season with soy, then scoop it into a bowl. The egg
// and the toss cook in real time and burn if left; an overfull wok spills, too much soy is salty. The food is loose bits that
// fly between containers (board, dish, bowls, wok, spoon), so every move is an arc, never a swap.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as F from './friedrice-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const rnd = (a, b) => a + Math.random() * (b - a);
const easeIn = (t) => t * t * t;

const WOK = V(0, 0, -0.5);
const BOARD = V(0, 0, 1.85);
const DISH = V(-1.95, 0, 0.95);
const BOTTLE = V(1.95, 0, 1.6);
const DIAL = V(1.95, 0, 0.6);
const EGG = V(1.45, 0.21, 1.6);
const BOWLS = [V(-1.4, 0, 1.9), V(0, 0, 2.0), V(1.4, 0, 1.9)];
const BOWL_COOK = V(0, 0, 1.75);
const SERVED = V(0, 0, 0.35);
const SERVED_S = 1.25;
const SPOON = V(1.55, 0, 2.05);
const BOWL_H = 0.48;
const WOK_H = 0.2;
const CHOPS = 8, SEG = 0.24;
const STALK_X = -1.1;
const HAND = V(0, 1.9, 1.3);

// Free choices. Ids carry the dish, since chip pictures are kept by id.
const MIXINS = [
  { id: 'fr-rice', name: 'Rice', swatch: '#F7F2E6', make: () => F.riceHeap() },
  ...Object.entries(F.MIX).map(([k, m]) => ({ id: 'fr-' + k, name: m.name, swatch: '#' + m.color.toString(16).padStart(6, '0'), make: () => F.mixIcon(k) })),
  { id: 'fr-done', name: 'Done', swatch: '#E0743A' }
];
const SEASON = [
  { id: 'fr-pepper', name: 'White pepper', swatch: '#C9BFA8' },
  { id: 'fr-oil', name: 'Sesame oil', swatch: '#C98A2E' },
  { id: 'fr-done', name: 'Done', swatch: '#E0743A' }
];

// A heat step gives each cooked piece its own copy of its material; put the shared ones back.
const reshare = (root, mats) => root.traverse((m) => {
  const key = m.isMesh && m.material && m.material.userData && m.material.userData.share;
  if (key && mats[key]) m.material = mats[key];
});

// A random spot in a disc, optionally around (cx, cz).
function spot(maxR, cx = 0, cz = 0, spread = 0) {
  for (;;) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (spread || maxR);
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (Math.hypot(x, z) <= maxR) return [x, z];
  }
}

// ---------- Containers ----------
const at = (obj) => () => obj.position;
const scaleOf = (obj) => () => obj.scale.x;

function wokBox(d) {
  return {
    center: at(d.wok), scale: () => d.wok.scale.x,
    top: (r) => Math.max(F.wokSurf(r) + 0.02, d.wokH > 0.004 ? 0.3 + d.wokH * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.82, 2))) : 0)
  };
}
const bowlWall = (r) => (r < 0.45 ? 0.12 : 0.12 + ((Math.min(r, 0.86) - 0.45) / 0.41) * 0.22);
function bowlBox(d) {
  return {
    center: at(d.bowl), scale: scaleOf(d.bowl),
    top: (r) => Math.max(bowlWall(r) + 0.015, 0.3 + d.bowlH * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.8, 2))))
  };
}
// A small bowl; h() is the height of its heap.
function smallBox(obj, h) {
  return { center: at(obj), scale: scaleOf(obj), top: (r) => Math.max(F.smallWall(r) + 0.02, 0.19 + h() * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.39, 2)))) };
}
function spoonBox(d) {
  const v = V(0, 0, 0);
  return {
    center: () => d.spoon.localToWorld(v.set(0, 0, 0)), scale: () => 1,
    top: (r) => 0.04 + d.spoonH * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.17, 2)))
  };
}

// Shared by setup and setupServed: the bits, rice materials and a ticker that draws them.
function base(k) {
  const d = { k };
  d.grainMat = M.mat(F.FR.rice, { roughness: 0.55 });
  d.bedMat = M.mat(F.FR.rice, { roughness: 0.75, map: F.riceTexture() });
  d.bedMat.userData.share = 'bed';
  d.bits = new F.Bits(k);
  F.foodKinds(d.bits, d.grainMat);
  d.heat = 0; d.flare = 0; d.wokH = 0; d.bowlH = 0; d.spoonH = 0;
  k.tickers.add((dt, now) => {
    d.bits.update(now);
    if (d.burner) F.flicker(d.burner, d.heat, d.flare, now);
    d.flare = Math.max(0, d.flare - dt * 1.6);
    if (d.wokBed) F.setBed(d.wokBed, d.wokH);
    if (d.bowlBed) F.setBed(d.bowlBed, d.bowlH);
    if (d.spoonBed) F.setBed(d.spoonBed, d.spoonH);
    if (d.heat > 0.5 && d.wok && d.wok.visible && Math.random() < dt * 2.2) d.k.puff(V(WOK.x + rnd(-0.4, 0.4), 0.7, WOK.z + rnd(-0.3, 0.3)), 0.6, 0.6);
  });
  return d;
}

function riceColor(d, hex, t = 1) {
  const c = new THREE.Color(hex);
  d.grainMat.color.lerp(c, t);
  d.bedMat.color.lerp(c, t);
}

function addBowl(d, pos, s) {
  d.bowl = M.bowl();
  d.bowl.position.copy(pos);
  d.bowl.scale.setScalar(s);
  d.bowlBed = F.riceBed(d.bedMat, 0.8);
  d.bowlBed.position.y = 0.3;
  d.bowl.add(d.bowlBed);
  d.k.stage.add(d.bowl);
  d.bowlC = bowlBox(d);
}

function addSpoon(d) {
  d.spoon = F.spoon();
  d.spoon.position.copy(SPOON);
  d.spoon.rotation.y = 0.55;
  d.spoonBed = F.riceBed(d.bedMat, 0.14);
  d.spoonBed.position.y = 0.04;
  d.spoon.add(d.spoonBed);
  d.spoonC = spoonBox(d);
  d.k.stage.add(d.spoon);
}

// Six invisible scoops over the mound: one on top, five around. Tapping one eats its part.
const sectorOf = (lx, lz) => (Math.hypot(lx, lz) < 0.3 ? 0 : 1 + Math.floor(((Math.atan2(lz, lx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2 / 5)));
function addScoops(d) {
  d.scoops = [];
  const hit = new THREE.MeshBasicMaterial({ visible: false });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), hit);
    const a = (i - 0.5) * (Math.PI * 2 / 5);
    const r = i ? 0.55 : 0;
    m.position.set(Math.cos(a) * r, d.bowlC.top(r), Math.sin(a) * r);
    m.userData.sector = i;
    d.bowl.add(m);
    d.scoops.push(m);
  }
}

function steamTicker(d) {
  d.ticker = (dt) => {
    if (d.bowl && Math.random() < dt * 2.5) d.k.puff(V(d.bowl.position.x, 0.9, d.bowl.position.z), 1.1, 0.8);
  };
  d.k.tickers.add(d.ticker);
}

export const friedrice = {
  id: 'friedrice',
  name: 'Fried rice',
  blurb: 'Scramble, add what you like, toss it over the flames',
  color: '#A15C10',
  piece: 'spoonful',
  ready: 'Fried rice is ready',
  wrapHint: 'Into the takeaway box, flaps folded',
  openHint: 'Tap the box to open it',

  setup(k) {
    const d = base(k);
    d.wok = F.wok();
    d.wok.position.copy(WOK);
    d.wokBed = F.riceBed(d.bedMat, 0.82);
    d.wokBed.position.y = 0.3;
    d.wok.add(d.wokBed);
    d.burner = F.burner();
    d.burner.position.copy(WOK);
    d.dial = F.gasDial();
    d.dial.position.copy(DIAL);
    k.stage.add(d.wok, d.burner, d.dial);
    d.wokC = wokBox(d);
    return d;
  },

  steps: [
    {
      title: 'Chop the spring onion',
      hint: 'Tap along the stalk to chop it',
      async start(d) {
        const { k } = d;
        this.cut = 0;
        this.chopped = 0;
        this.chain = null;
        this.done = false;
        d.board = F.board();
        d.board.position.copy(BOARD);
        d.board.scale.setScalar(0.001);
        d.boardC = { center: at(d.board), scale: () => 1, top: () => 0.12 };
        d.onion = F.springOnion(CHOPS, SEG);
        d.onion.position.set(STALK_X, 0.19, BOARD.z);
        d.onion.scale.setScalar(0.001);
        d.knife = F.cleaver();
        d.knife.position.set(STALK_X + 0.2 + SEG * CHOPS + 0.25, 0.5, BOARD.z);
        d.knife.scale.setScalar(0.001);
        d.dish = M.dipDish();
        d.dish.position.copy(DISH);
        d.dish.scale.setScalar(0.001);
        d.dishC = { center: at(d.dish), scale: scaleOf(d.dish), top: (r) => 0.075 + Math.max(0, 0.06 - r * 0.15) };
        k.stage.add(d.board, d.onion, d.knife, d.dish);
        pop(k, d.board, 1, 450);
        await wait(120);
        pop(k, d.onion, 1, 450);
        pop(k, d.dish, 1.15, 450);
        await pop(k, d.knife, 1, 400);
      },
      // Each cut takes the piece nearest the tap; it falls apart into rings that hop across the board.
      async chop(d, seg, ui) {
        const { k } = d;
        seg.userData.cut = true;
        this.cut++;
        ui.progress(this.cut / CHOPS);
        const x = d.onion.position.x + seg.position.x;
        const knife = d.knife;
        this.chain = (this.chain || Promise.resolve()).then(async () => {
          await k.fly(knife, V(x + SEG / 2 + 0.02, 0.55, BOARD.z), 110, 0);
          await k.tween(90, (e) => { knife.position.y = 0.55 - 0.43 * e; }, ease.in || easeIn);
          seg.visible = false;
          for (let j = 0; j < 3; j++) {
            const lx = x - BOARD.x + (j - 1) * SEG * 0.33;
            const it = d.bits.add('onion', d.boardC, lx, 0, 0.02);
            if (!it) continue;
            const [tx, tz] = [lx + rnd(-0.15, 0.25), rnd(-0.42, 0.42)];
            d.bits.send(it, d.boardC, tx, tz, { ms: 320, arc: 0.22, spin: 3 });
          }
          await k.tween(110, (e) => { knife.position.y = 0.12 + 0.43 * e; });
          this.chopped++;
          // Only once the last piece has really been cut do the rings go to the dish.
          if (this.chopped >= CHOPS && !this.done) { this.done = true; this.finish(d, ui); }
        });
      },
      async finish(d, ui) {
        const { k } = d;
        await wait(250);
        k.fly(d.knife, V(4.6, 0.4, BOARD.z), 500, 0.3).then(() => { d.knife.visible = false; });
        d.bits.of(d.boardC, 'onion').forEach((it, i) => {
          const [x, z] = spot(0.26);
          d.bits.send(it, d.dishC, x, z, { delay: i * 18, ms: 520, arc: 0.9 });
        });
        await wait(900);
        k.fly(d.onion, V(-5, 0.2, BOARD.z), 600, 0.3);
        await k.fly(d.board, V(-5, 0, BOARD.z), 600, 0.3);
        d.board.visible = false;
        d.onion.visible = false;
        ui.next();
      },
      down(d, e, ui) {
        const segs = d.onion.userData.segs.filter((s) => !s.userData.cut);
        if (!segs.length) return;
        const p = d.k.point(e, 0.19);
        let best = segs[0], bd = Infinity;
        for (const s of segs) { const dist = Math.abs(d.onion.position.x + s.position.x - p.x); if (dist < bd) { bd = dist; best = s; } }
        this.chop(d, best, ui);
      },
      async skip(d, ui) {
        for (const s of d.onion.userData.segs.filter((x) => !x.userData.cut)) { this.chop(d, s, ui); await wait(60); }
      }
    },

    {
      title: 'Scramble an egg',
      hint: 'Twist two fingers to turn up the gas, or tap the dial',
      start(d) {
        this.phase = 'gas';
        this.gas = 0;
        this.stir = 0;
        this.last = null;
        this.dialDrag = null;
        this.h = null;
      },
      // The gas: a two-finger twist turns the dial; a circle drawn around it or a tap does too.
      turn(d, ui, amount) {
        if (this.phase !== 'gas') return;
        this.gas = Math.min(1, this.gas + amount);
        F.setDial(d.dial, this.gas);
        d.heat = this.gas;
        ui.progress(this.gas);
        if (this.gas >= 1) this.lit(d, ui);
      },
      tapDial(d, ui) {
        const from = this.gas, to = Math.min(1, from + 0.34);
        return d.k.tween(260, (e) => this.turn(d, ui, from + (to - from) * e - this.gas), ease.out);
      },
      async lit(d, ui) {
        const { k } = d;
        this.phase = 'wait';
        for (let i = 0; i < 5; i++) k.puff(V(WOK.x + rnd(-0.5, 0.5), 0.6, WOK.z + rnd(-0.4, 0.4)), 0.8, 0.7);
        ui.hint('Tap the egg to crack it into the wok');
        d.egg = F.egg();
        d.egg.position.copy(EGG);
        d.egg.rotation.z = 1.2;
        d.egg.scale.setScalar(0.001);
        k.stage.add(d.egg);
        await k.tween(380, (e) => d.egg.scale.set(Math.max(0.001, e), Math.max(0.001, 1.25 * e), Math.max(0.001, e)), ease.back);
        // Curds that appear as you stir.
        this.curds = [];
        for (let i = 0; i < 26; i++) {
          const [x, z] = spot(0.55);
          const it = d.bits.add('egg', d.wokC, x, z, 0.01, 0);
          if (it) this.curds.push(it);
        }
        this.phase = 'egg';
      },
      twist(d, da, ui) { this.turn(d, ui, Math.abs(da) / 2.6); },
      dialAngle(d, e) { const p = d.k.point(e, 0.2); return Math.atan2(p.z - DIAL.z, p.x - DIAL.x); },
      async crack(d, ui) {
        const { k } = d;
        this.phase = 'cracking';
        const over = V(WOK.x + 0.15, 1.45, WOK.z + 0.25);
        k.tween(420, (e) => { d.egg.rotation.z = 1.2 * (1 - e); });
        await k.fly(d.egg, over, 420, 0.6);
        await k.tween(90, (e) => { d.egg.position.y = 1.45 - 0.12 * Math.sin(Math.PI * e); });
        d.egg.visible = false;
        const halves = [F.shellHalf(true), F.shellHalf(false)];
        halves.forEach((h, i) => {
          h.position.copy(d.egg.position);
          k.stage.add(h);
          const s = i ? 1 : -1;
          k.tween(380, (e) => { h.rotation.z = s * 1.2 * e; h.position.x = over.x + s * 0.25 * e; });
        });
        d.fried = F.friedEgg();
        d.fried.position.set(over.x, over.y - 0.1, over.z);
        d.fried.scale.set(0.3, 1, 0.3);
        k.stage.add(d.fried);
        const land = V(WOK.x + 0.15, F.wokSurf(0) + 0.025, WOK.z + 0.1);
        k.tween(420, (e) => d.fried.scale.set(0.3 + 0.7 * e, 1, 0.3 + 0.7 * e), ease.out);
        await k.fly(d.fried, land, 420, 0, easeIn);
        for (let i = 0; i < 6; i++) k.puff(V(land.x, 0.5, land.z), 0.8, 0.7);
        halves.forEach((h, i) => k.fly(h, V(4.4, 0.3, i ? 0.2 : -0.4), 650, 0.8).then(() => { h.visible = false; }));
        d.spatula = F.spatula();
        d.spatula.position.set(WOK.x + 0.6, 0.62, WOK.z + 0.35);
        d.spatula.scale.setScalar(0.001);
        k.stage.add(d.spatula);
        pop(k, d.spatula, 1, 350);
        // The egg cooks on the hot wok from now on: stir it into curds and take it off before it burns.
        this.phase = 'stir';
        const h = this.h = ui.heat({ food: 'egg', kind: 'burn', ruin: 'burnt', cookS: 4, goodS: 3, overS: 2, objects: [d.wok, d.fried], action: 'Egg is done', look: (t) => this.look(d, t) });
        ui.hint('Stir in circles to scramble');
        let fresh = false;
        k.tickers.add(this.tick = () => { if (h.mats && !fresh) { fresh = true; reshare(d.wok, { bed: d.bedMat }); } });
        const how = await h.done;
        k.tickers.delete(this.tick);
        d.eggHow = how;
        // Not stirred, it sets as one flat sheet that breaks into big pieces.
        if (this.stir < 0.5) ui.flaw('Egg not stirred: big flat pieces');
        this.stir = 1;
        this.apply(d, ui, 0, null);
        this.finish(d, ui);
      },
      // Overcooked, the curds go brown, then black.
      look(d, t) {
        const dark = new THREE.Color(0x3A2410);
        d.bits.kinds.egg.mesh.material.color.setHex(F.FR.egg).lerp(dark, t * 0.85);
        const { white, yolk } = d.fried.userData;
        white.material.color.setHex(F.FR.eggWhite).lerp(dark, t * 0.85);
        yolk.material.color.setHex(F.FR.yolk).lerp(dark, t * 0.85);
      },
      angle(d, e) { const p = d.k.point(e, 0.5); return { a: Math.atan2(p.z - WOK.z, p.x - WOK.x), p }; },
      apply(d, ui, da, p) {
        const t = Math.min(1, this.stir);
        const { white, yolk } = d.fried.userData;
        white.scale.set(Math.max(0.001, 1 - t), 1, Math.max(0.001, 0.85 * (1 - t)));
        yolk.scale.set(Math.max(0.001, 1 - t * 1.1), 0.7, Math.max(0.001, 1 - t * 1.1));
        this.curds.forEach((it, i) => {
          it.s = Math.max(0, Math.min(1, t * 1.8 - (i / this.curds.length) * 0.8));
          const c = Math.cos(-da * 0.7), s = Math.sin(-da * 0.7);
          [it.lx, it.lz] = [it.lx * c - it.lz * s, it.lx * s + it.lz * c];
          it.ry += da;
        });
        if (p) {
          const r = Math.min(0.85, Math.hypot(p.x - WOK.x, p.z - WOK.z));
          const a = Math.atan2(p.z - WOK.z, p.x - WOK.x);
          d.spatula.position.set(WOK.x + Math.cos(a) * r, F.wokSurf(r) + 0.06, WOK.z + Math.sin(a) * r);
          d.spatula.rotation.y = -a * 0.25;
        }
      },
      async finish(d, ui) {
        d.fried.visible = false;
        await d.k.fly(d.spatula, V(4.2, 0.6, -0.4), 500, 0.4);
        d.spatula.visible = false;
        ui.next();
      },
      down(d, e, ui) {
        if (this.phase === 'gas') this.dialDrag = { a: this.dialAngle(d, e), x: e.clientX, y: e.clientY, moved: false };
        else if (this.phase === 'egg') this.crack(d, ui);
        else if (this.phase === 'stir') this.last = this.angle(d, e).a;
      },
      move(d, e, ui) {
        if (this.phase === 'gas' && this.dialDrag) {
          const g = this.dialDrag;
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) g.moved = true;
          const a = this.dialAngle(d, e);
          let da = a - g.a;
          if (da > Math.PI) da -= Math.PI * 2;
          if (da < -Math.PI) da += Math.PI * 2;
          g.a = a;
          if (g.moved) this.turn(d, ui, Math.abs(da) / (Math.PI * 2));
          return;
        }
        if (this.phase !== 'stir' || this.last == null || this.h.state === 'off') return;
        const { a, p } = this.angle(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        this.stir += Math.abs(da) / (Math.PI * 2 * 2);
        this.apply(d, ui, da, p);
      },
      up(d, e, ui) {
        this.last = null;
        const g = this.dialDrag;
        this.dialDrag = null;
        if (this.phase === 'gas' && g && !g.moved) this.tapDial(d, ui);
      },
      twoDown() { this.dialDrag = null; this.last = null; },
      // Lights the gas and cracks the egg; the cook scrambles it and takes it off.
      async skip(d, ui) {
        if (this.phase === 'gas') { const from = this.gas; await d.k.tween(600, (e) => this.turn(d, ui, from + (1 - from) * e - this.gas)); }
        while (this.phase === 'wait' || this.phase === 'gas') await wait(100);
        if (this.phase === 'egg') await this.crack(d, ui);
      },
      end(d) { if (this.tick) d.k.tickers.delete(this.tick); }
    },

    {
      title: 'Rice and mix-ins',
      hint: 'Tap to add rice and whatever you like, then tap Done',
      start(d, ui) {
        this.done = false;
        d.handC = { center: () => HAND, scale: () => 1, top: () => 0 };
        d.load = 0;
        d.portions = 0;
        d.mix = {};
        this.a = ui.amount({ label: 'In the wok', ideal: [0.45, 0.9] });
        ui.choices(MIXINS, (id) => (id === 'fr-done' ? this.finish(d, ui) : this.add(d, id.slice(3))));
      },
      // A portion flies from above the table into the wok. Rice heaps up; mix-ins scatter on top.
      add(d, kind) {
        if (this.done) return;
        const { k, bits } = d;
        d.mix[kind] = (d.mix[kind] || 0) + 1;
        const rice = kind === 'rice';
        if (rice) d.portions++;
        d.load += rice ? 0.2 : 0.07;
        this.a.set(d.load);
        const n = rice ? 105 : 12;
        for (let i = 0; i < n; i++) {
          const it = bits.add(kind, d.handC, rnd(-0.2, 0.2), rnd(-0.2, 0.2), 0);
          if (!it) break;
          const [x, z] = rice ? spot(0.74) : spot(0.7);
          bits.send(it, d.wokC, x, z, { delay: (i / n) * 300 + rnd(0, 60), ms: rnd(380, 480), arc: 0.3, dy: rice ? 0 : rnd(0, 0.04) });
        }
        if (rice) {
          const h0 = d.wokH, h1 = h0 + 0.05;
          k.tween(600, (e) => { d.wokH = h0 + (h1 - h0) * e; }, ease.linear);
        }
        wait(500).then(() => k.puff(V(WOK.x + rnd(-0.3, 0.3), 0.6, WOK.z), 0.6, 0.6));
      },
      async finish(d, ui) {
        if (this.done) return;
        if (!d.portions) { ui.hint('Add some rice first'); return; }
        this.done = true;
        ui.choicesDone();
        await wait(600);
        ui.next();
      },
      // Three portions of rice with peas and carrot.
      async skip(d, ui) {
        while (d.portions < 3) { this.add(d, 'rice'); await wait(250); }
        if (Object.keys(d.mix).length === 1) { this.add(d, 'pea'); await wait(200); this.add(d, 'carrot'); }
        this.finish(d, ui);
      }
    },

    {
      title: 'Toss the wok',
      hint: 'Flick up to toss the rice. Take it off the heat when it smells toasty',
      hintTilt: 'Shake the phone or flick up to toss. Take it off the heat when it smells toasty',
      async start(d, ui) {
        const { k } = d;
        this.n = 0; this.busy = false; this.anchor = null; this.spilled = 0;
        d.tableC = { center: () => WOK, scale: () => 1, top: () => 0.03 };
        this.c0 = d.grainMat.color.getHex();
        this.mixC = Object.keys(F.MIX).map((m) => [d.bits.kinds[m].mesh.material, d.bits.kinds[m].mesh.material.color.getHex()]);
        const h = this.h = ui.heat({ food: 'fried rice', kind: 'burn', ruin: 'burnt', cookS: 6, goodS: 4, overS: 2.5, objects: [d.wok], action: 'Off the heat', look: (t) => this.look(d, t) });
        let fresh = false;
        k.tickers.add(this.tick = () => {
          if (h.mats && !fresh) { fresh = true; reshare(d.wok, { bed: d.bedMat }); }
          if (h.level < 1) {
            riceColor(d, this.c0, 1);
            riceColor(d, F.FR.toasted, h.level);
          }
        });
        const how = await h.done;
        k.tickers.delete(this.tick);
        d.tossHow = how;
        if (this.n < 3) ui.flaw('Hardly tossed: some rice stuck and scorched');
        if (d.load > 0.9) ui.flaw('Wok too full: soggy, not smoky');
        await wait(400);
        ui.next();
      },
      // Too long on the flame: the grains brown, then char.
      look(d, t) {
        riceColor(d, F.FR.toasted, 1);
        riceColor(d, 0x3A2412, t * 0.8);
        for (const [m, c] of this.mixC) m.color.setHex(c).lerp(new THREE.Color(0x2A1A10), t * 0.5);
      },
      async toss(d, ui, power = 1) {
        if (this.busy || !this.h || this.h.state === 'off' || this.h.state === 'ruined') return;
        this.busy = true;
        const { k, bits } = d;
        this.n++;
        d.flare = 0.8 + 0.3 * power;
        const items = bits.of(d.wokC);
        // An overfull wok throws rice over the side; far too full and it all goes over.
        const spill = d.load > 1.3 ? 0.7 : d.load > 0.9 ? 0.05 * (d.load - 0.8) * 4 : 0;
        for (const it of items) {
          if (spill && Math.random() < spill) {
            const a = Math.random() * Math.PI * 2, r = rnd(1.35, 1.9);
            bits.send(it, d.tableC, Math.cos(a) * r, Math.sin(a) * r * 0.8, { delay: rnd(0, 120), ms: rnd(500, 700), arc: rnd(0.8, 1.4), spin: 9 });
            this.spilled++;
            continue;
          }
          if (Math.random() > 0.5) continue;
          const [x, z] = spot(it.kind === 'rice' ? 0.74 : 0.7);
          bits.send(it, d.wokC, x, z, { delay: 60 + rnd(0, 90), ms: rnd(480, 660), arc: rnd(0.6, 1.3) * power, spin: 9 * power });
        }
        if (spill) d.wokH = Math.max(0.03, d.wokH * (1 - spill));
        k.tween(520, (e) => {
          const s = Math.sin(Math.PI * e);
          d.wok.position.set(WOK.x, s * 0.22, WOK.z + s * 0.16);
          d.wok.rotation.x = -Math.sin(Math.PI * 2 * e) * 0.1;
        }, ease.linear);
        for (let i = 0; i < 4; i++) k.puff(V(WOK.x + rnd(-0.6, 0.6), 0.9, WOK.z - 0.3), 0.8, 0.8);
        await wait(380);
        this.busy = false;
        if (d.load > 1.3) {
          await wait(500);
          ui.ruin({ title: 'Rice all over the stove', hint: 'The wok was far too full to toss. Throw it in the bin and start again', objects: [d.wok] });
        }
      },
      // A flick up tosses hard; a slow drag up still tosses (decided after the flick check).
      down(d, e) { this.anchor = e.clientY; },
      up(d, e, ui) {
        const slow = this.anchor != null && this.anchor - e.clientY > 40;
        this.anchor = null;
        this.flicked = false;
        if (slow) queueMicrotask(() => { if (!this.flicked) this.toss(d, ui, 0.8); });
      },
      flick(d, v, ui) {
        if (v.vy > -400 || Math.abs(v.vy) < Math.abs(v.vx)) return;
        this.flicked = true;
        this.toss(d, ui, Math.min(1.4, 0.8 + v.speed / 2500));
      },
      shake(d, strength, ui) { this.toss(d, ui, Math.min(1.4, 0.7 + strength * 0.25)); },
      end(d) { if (this.tick) d.k.tickers.delete(this.tick); }
    },

    {
      title: 'Season it',
      hint: 'Press and hold to pour the soy sauce, add what you like, then tap Done',
      hintTilt: 'Tilt the phone to pour the soy sauce, add what you like, then tap Done',
      async start(d, ui) {
        this.held = false;
        this.auto = false;
        this.lean = 0;
        this.phase = 'intro';
        d.soy = 0;
        d.season = {};
        this.from = d.grainMat.color.clone();
        this.rough = d.grainMat.roughness;
        d.bottle = F.soyBottle();
        d.bottle.position.copy(BOTTLE);
        d.bottle.scale.setScalar(0.001);
        d.stream = F.stream();
        d.k.stage.add(d.bottle, d.stream);
        this.a = ui.amount({ label: 'Soy', ideal: [0.35, 0.7] });
        ui.choices(SEASON, (id) => (id === 'fr-done' ? this.finish(d, ui) : this.add(d, id.slice(3))));
        await pop(d.k, d.bottle, 0.9);
        this.phase = 'pour';
        d.k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
      },
      // The rice turns golden as the soy goes in; past that it goes dark, wet and glossy.
      tint(d) {
        const s = d.soy;
        const c = this.from.clone().lerp(new THREE.Color(F.FR.golden), Math.min(1, s / 0.55));
        if (s > 0.7) c.lerp(new THREE.Color(0x5E3415), Math.min(1, (s - 0.7) / 0.6));
        d.grainMat.color.copy(c);
        d.bedMat.color.copy(c);
        d.grainMat.roughness = Math.max(0.15, this.rough - Math.max(0, s - 0.7) * 0.6 - (d.season.oil || 0) * 0.08);
      },
      pourTick(d, dt) {
        const b = d.bottle;
        const want = this.held || this.auto || this.lean > 0.8;
        const target = want ? 1 : 0;
        b.userData.tilt = (b.userData.tilt || 0) + (target - (b.userData.tilt || 0)) * Math.min(1, dt * 7);
        const t = b.userData.tilt;
        b.position.set(BOTTLE.x - 1.1 * t, 1.9 * t, BOTTLE.z - 1.8 * t);
        b.rotation.z = 2.0 * t;
        const pouring = this.phase === 'pour' && want && t > 0.8;
        d.stream.visible = pouring;
        if (!pouring) return;
        const spout = b.localToWorld(V(0, 1.1, 0));
        const r = Math.hypot(spout.x - WOK.x, spout.z - WOK.z);
        const floor = Math.max(F.wokSurf(r), 0.3 + d.wokH * 0.7);
        d.stream.position.copy(spout);
        d.stream.scale.set(1, Math.max(0.05, spout.y - floor), 1);
        d.soy += dt / 2.4;
        this.a.set(d.soy);
        this.tint(d);
        // The rice turns slowly in the wok while the soy goes in.
        for (const it of d.bits.of(d.wokC)) {
          if (it.fly) continue;
          const a = dt * 0.9, cs = Math.cos(a), sn = Math.sin(a);
          [it.lx, it.lz] = [it.lx * cs - it.lz * sn, it.lx * sn + it.lz * cs];
        }
        if (Math.random() < dt * 6) d.k.puff(V(spout.x, 0.6, spout.z), 0.4, 0.6);
      },
      add(d, kind) {
        if (this.phase !== 'pour') return;
        d.season[kind] = (d.season[kind] || 0) + 1;
        if (kind === 'pepper') {
          for (let i = 0; i < 12; i++) {
            const it = d.bits.add('pepper', d.handC, rnd(-0.1, 0.1), rnd(-0.1, 0.1), 0);
            if (!it) break;
            const [x, z] = spot(0.7);
            d.bits.send(it, d.wokC, x, z, { delay: i * 20, ms: 450, arc: 0.2, dy: 0.02 });
          }
        } else {
          // Sesame oil: a glossy sheen and a fragrant puff.
          this.tint(d);
          for (let i = 0; i < 4; i++) d.k.puff(V(WOK.x + rnd(-0.4, 0.4), 0.7, WOK.z + rnd(-0.3, 0.3)), 0.5, 0.5);
        }
      },
      async finish(d, ui) {
        if (this.phase !== 'pour') return;
        this.phase = 'done';
        this.held = this.auto = false;
        d.stream.visible = false;
        ui.choicesDone();
        if (d.soy > 1.25) {
          ui.ruin({ title: 'The rice is swimming in soy', hint: 'Far too salty to eat. Throw it in the bin and start again', objects: [d.wok] });
          return;
        }
        const w = this.a.verdict();
        if (w === 'little') ui.flaw(d.soy ? 'Not much soy: a bit plain' : 'No soy: plain rice');
        if (w === 'much') ui.flaw('Too much soy: salty and soggy');
        await wait(450);
        d.k.tickers.delete(this.tick);
        await d.k.fly(d.bottle, V(4.6, 0, 0.8), 500, 0.3);
        d.bottle.visible = false;
        ui.next();
      },
      // Tipping the phone sideways or away from you tips the bottle the same amount.
      tilt(d, { x, y }) { this.lean = Math.min(1, Math.max(Math.abs(x), y) * 1.6); },
      down() { this.held = true; },
      up() { this.held = false; },
      // The right splash of soy, then done.
      async skip(d, ui) {
        while (this.phase === 'intro') await wait(80);
        if (this.phase !== 'pour') return;
        this.auto = true;
        while (d.soy < 0.5 && this.phase === 'pour') await wait(50);
        this.auto = false;
        await wait(300);
        this.finish(d, ui);
      },
      end(d) { this.held = false; this.auto = false; if (d.stream) d.stream.visible = false; if (this.tick) d.k.tickers.delete(this.tick); }
    },

    {
      title: 'Into the bowl',
      hint: 'Tap the wok to scoop it out',
      async start(d) {
        this.scoops = 0;
        this.sprinkles = 0;
        this.busy = false;
        this.done = false;
        this.phase = 'wait';
        addBowl(d, BOWL_COOK, 0.001);
        await pop(d.k, d.bowl, 0.82, 450);
        this.phase = 'scoop';
      },
      async scoop(d, ui) {
        const { k, bits } = d;
        this.busy = true;
        this.scoops++;
        ui.progress(this.scoops / 4);
        const left = bits.of(d.wokC);
        const take = this.scoops >= 3 ? left : left.filter(() => Math.random() < 1 / (4 - this.scoops));
        take.forEach((it, i) => {
          const [x, z] = spot(0.72);
          bits.send(it, d.bowlC, x, z, { delay: 120 + (i / take.length) * 380, ms: rnd(460, 560), arc: rnd(0.7, 1.0), spin: 6, dy: it.kind === 'rice' ? 0 : rnd(0, 0.03) });
        });
        const w0 = d.wokH, b0 = d.bowlH;
        const w1 = WOK_H * (1 - this.scoops / 3), b1 = BOWL_H * (this.scoops / 3);
        k.tween(900, (e) => { d.wokH = w0 + (w1 - w0) * e; d.bowlH = b0 + (b1 - b0) * e; }, ease.linear);
        await k.tween(560, (e) => {
          const s = Math.sin(Math.PI * e);
          d.wok.rotation.x = s * 0.32;
          d.wok.position.set(WOK.x, s * 0.25, WOK.z + s * 0.3);
        });
        await wait(300);
        this.busy = false;
        if (this.scoops === 3) {
          this.phase = 'top';
          k.tween(500, (e) => { d.heat = 1 - e; F.setDial(d.dial, 1 - e); });
          ui.hint(ui.tilting ? 'Shake the phone or tap to add the spring onion' : 'Tap to add the spring onion');
        }
      },
      async sprinkle(d, ui) {
        const { bits } = d;
        this.busy = true;
        this.sprinkles++;
        ui.progress(0.75 + this.sprinkles * 0.125);
        const onion = bits.of(d.dishC, 'onion');
        const take = this.sprinkles >= 2 ? onion : onion.slice(0, Math.ceil(onion.length / 2));
        take.forEach((it, i) => {
          const [x, z] = spot(0.6);
          bits.send(it, d.bowlC, x, z, { delay: i * 35, ms: 520, arc: 0.8, spin: 2, dy: 0.02 });
        });
        await wait(650);
        this.busy = false;
        if (this.sprinkles >= 2 && !this.done) { this.done = true; ui.next(); }
      },
      down(d, e, ui) {
        if (this.busy) return;
        if (this.phase === 'scoop') this.scoop(d, ui);
        else if (this.phase === 'top') this.sprinkle(d, ui);
      },
      shake(d, strength, ui) { if (!this.busy && this.phase === 'top') this.sprinkle(d, ui); },
      async skip(d, ui) {
        while (!this.done) {
          if (this.busy || this.phase === 'wait') { await wait(80); continue; }
          if (this.phase === 'scoop') await this.scoop(d, ui);
          else await this.sprinkle(d, ui);
        }
      }
    }
  ],

  // The wok goes back to the stove, the bowl comes to the middle and a spoon is set beside it.
  async serve(d) {
    const { k } = d;
    k.fly(d.wok, V(5.2, 0.3, WOK.z), 650, 0.4).then(() => { d.wok.visible = false; });
    k.fly(d.burner, V(5.2, 0, WOK.z), 650, 0.2).then(() => { d.burner.visible = false; });
    k.fly(d.dial, V(5.2, 0, DIAL.z), 650, 0.2).then(() => { d.dial.visible = false; });
    k.fly(d.dish, V(-5, 0, DISH.z), 600, 0.3).then(() => { d.dish.visible = false; });
    k.tween(700, (e) => d.bowl.scale.setScalar(0.82 + (SERVED_S - 0.82) * e));
    await k.fly(d.bowl, SERVED, 700, 0.3);
    addScoops(d);
    addSpoon(d);
    d.spoon.scale.setScalar(0.001);
    await pop(k, d.spoon, 1);
    steamTicker(d);
  },

  setupServed(k) {
    const d = base(k);
    addBowl(d, SERVED, SERVED_S);
    d.bowlH = BOWL_H;
    riceColor(d, F.FR.golden);
    const add = (kind, n, maxR, dy) => { for (let i = 0; i < n; i++) { const [x, z] = spot(maxR); d.bits.add(kind, d.bowlC, x, z, dy()); } };
    add('rice', 420, 0.72, () => 0);
    add('egg', 26, 0.7, () => rnd(0, 0.03));
    add('pea', 36, 0.7, () => rnd(0, 0.03));
    add('carrot', 36, 0.7, () => rnd(0, 0.03));
    add('onion', 24, 0.58, () => 0.02);
    addScoops(d);
    addSpoon(d);
    // Draw the bits now, so a picture taken before the first frame shows the food.
    d.bits.update(performance.now());
    F.setBed(d.bowlBed, d.bowlH);
    return d;
  },

  // The menu picture frames the bowl.
  photo(d) { return d.bowl; },

  // A takeaway box lowers over the bowl, its flaps fold shut and the handle comes up.
  async wrap(d, instant = false) {
    const { k } = d;
    if (d.ticker) k.tickers.delete(d.ticker);
    if (!d.box) { d.box = F.takeaway(); k.stage.add(d.box); }
    const { flaps, handle } = d.box.userData;
    d.box.visible = true;
    d.box.position.set(SERVED.x, instant ? 0 : 3.4, SERVED.z);
    handle.visible = true;
    if (instant) {
      flaps.forEach((f) => F.setFlap(f, 0));
      handle.rotation.x = 0;
      return;
    }
    flaps.forEach((f) => F.setFlap(f, 1));
    handle.visible = false;
    handle.rotation.x = -1.25;
    await k.tween(650, (e) => { d.box.position.y = 3.4 * (1 - e); }, ease.out);
    for (const pair of [[0, 1], [2, 3]]) {
      await k.tween(320, (e) => pair.forEach((i) => F.setFlap(flaps[i], 1 - e)), ease.inOut);
    }
    handle.visible = true;
    await k.tween(380, (e) => { handle.rotation.x = -1.25 * (1 - e); }, ease.back);
  },

  async unwrap(d) {
    const { k } = d;
    const { flaps, handle } = d.box.userData;
    await k.tween(280, (e) => { handle.rotation.x = -1.25 * e; });
    handle.visible = false;
    for (const pair of [[2, 3], [0, 1]]) await k.tween(260, (e) => pair.forEach((i) => F.setFlap(flaps[i], e)), ease.out);
    for (let i = 0; i < 12; i++) k.puff(V(SERVED.x, 1.0, SERVED.z), 1.6, 1.2);
    await k.fly(d.box, V(3.6, 3.2, -2.2), 700, 0.6);
    d.box.visible = false;
    handle.visible = true;
    steamTicker(d);
  },

  eatables(d) { return (d.scoops || []).filter((x) => x.visible && !x.userData.eaten); },

  // The spoon takes a heaped scoop from that part of the mound, the mound sinks, and it is eaten.
  async bite(d, scoop) {
    const { k, bits } = d;
    scoop.userData.eaten = true;
    const sp = d.spoon;
    const home = sp.position.clone(), r0 = sp.rotation.y;
    const target = scoop.getWorldPosition(V(0, 0, 0));
    await k.fly(sp, V(target.x - 0.05, target.y + 0.12, target.z + 0.05), 320, 0.4);
    const mine = bits.of(d.bowlC).filter((it) => sectorOf(it.lx, it.lz) === scoop.userData.sector);
    const eatenNow = d.scoops.filter((s) => s.userData.eaten).length;
    const h0 = d.bowlH, h1 = BOWL_H * (1 - eatenNow / 6);
    k.tween(420, (e) => { d.bowlH = h0 + (h1 - h0) * e; d.spoonH = 0.09 * e; });
    const onSpoon = mine.filter((it, i) => i % 3 === 0).slice(0, 26);
    onSpoon.forEach((it) => {
      const [x, z] = spot(0.12);
      bits.send(it, d.spoonC, x, z, { ms: 260, arc: 0.12, spin: 1, dy: 0.01 });
    });
    const rest = mine.filter((it) => !onSpoon.includes(it));
    k.tween(380, (e) => rest.forEach((it) => { it.s = Math.max(0, 1 - e); }));
    await k.tween(300, (e) => { sp.position.y = target.y + 0.12 - 0.08 * Math.sin(Math.PI * e); });
    for (const s of d.scoops) if (!s.userData.eaten) s.position.y = d.bowlC.top(Math.hypot(s.position.x, s.position.z));
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    await k.fly(sp, mouth, 460, 0.3, easeIn);
    onSpoon.forEach((it) => { it.s = 0; });
    d.spoonH = 0;
    rest.forEach((it) => { it.s = 0; });
    scoop.visible = false;
    if (!this.eatables(d).length) d.bowlH = 0;
    await k.fly(sp, home, 420, 0.3);
    sp.rotation.y = r0;
  }
};
