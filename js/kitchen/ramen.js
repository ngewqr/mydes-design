// Japanese ramen (tonkotsu): drop the noodle block into boiling water, stir it loose, drain it into the bowl, pour the
// broth, add the toppings, sprinkle spring onions. Each step has its words, pointer handlers and a skip.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as RM from './ramen-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lerp = (a, b, t) => a + (b - a) * t;
const POT = V(0, 0, -1.1);
const POT_BACK = V(0, 0, -1.55);  // where the pot waits while the bowl comes in
const BOWL = V(0, 0, 1.1);
const BLOCK = V(0, 0, 1.45);
const BOARD_Z = -1.3;
const LEVEL = 0.56;          // broth surface when full
const IN_POT = 0.3;          // noodle group height while in the pot
const ONIONS = 30;
const easeIn = ease.in || ((t) => t * t * t);

const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);

// Where the noodles sit in the bowl: three bundles, each eaten in one bite.
const BUNDLES = [V(-0.26, 0, -0.22), V(0.26, 0, -0.1), V(0, 0, 0.3)];

// The toppings on the board, and where each one goes in the bowl (bowl-relative).
const TOPPINGS = [
  { kind: 'egg', x: -1.8, to: [0.62, 0.62, 0.22], rot: [0.32, 0.5, 0.12] },
  { kind: 'egg', x: -1.08, to: [0.72, 0.62, -0.28], rot: [0.28, -0.35, 0.1] },
  { kind: 'pork', x: -0.36, to: [-0.6, 0.63, 0.3], rot: [0.22, 0, -0.18] },
  { kind: 'pork', x: 0.36, to: [-0.7, 0.62, -0.25], rot: [0.12, 0, -0.26] },
  { kind: 'nori', x: 1.08, to: [-0.08, 0.36, -0.74], rot: [-0.26, 0.08, 0] },
  { kind: 'naruto', x: 1.8, to: [0.26, 0.6, 0.66], rot: [0.25, 0.3, 0] }
];
const make = (kind) => (kind === 'egg' ? RM.eggHalf() : kind === 'pork' ? RM.porkSlice() : kind === 'nori' ? RM.nori() : RM.naruto());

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

// Moves every strand between two poses (0 = from, 1 = to).
function pose(d, from, to, t) {
  for (const s of d.strands) {
    const a = s.userData[from], b = s.userData[to];
    s.position.lerpVectors(a.p, b.p, t);
    s.rotation.set(lerp(a.rx, b.rx, t), lerp(a.ry, b.ry, t), lerp(a.rz, b.rz, t));
    s.scale.set(lerp(a.sx, b.sx, t), 1, 1);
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

function dropRing(d, x, z, instant = false) {
  const kit = d.onionKit;
  const m = new THREE.Mesh(kit.geo, kit.mats[d.rings.length % 3 === 0 ? 1 : 0]);
  m.castShadow = true;
  m.rotation.set(Math.PI / 2 + rand(-0.5, 0.5), rand(0, 3), rand(-0.4, 0.4));
  const y = 0.6 + rand(0, 0.05);
  d.k.stage.add(m);
  d.rings.push(m);
  if (instant) { m.position.set(x, y, z); return; }
  m.position.set(x + rand(-0.1, 0.1), 1.3, z + rand(-0.1, 0.1));
  d.k.fly(m, V(x, y, z), 360, 0.1, ease.out);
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
    const d = { k, toppings: [], rings: [], onionKit: RM.onionKit() };
    d.pot = RM.pot();
    d.pot.position.copy(POT);
    k.stage.add(d.pot);
    d.board = RM.board(1.5, 1.15);
    d.board.position.copy(BLOCK);
    k.stage.add(d.board);
    buildNoodles(d);
    pose(d, 'block', 'block', 0);
    d.noodles.position.set(BLOCK.x, 0.08, BLOCK.z);
    d.noodles.rotation.y = 0.2;
    k.stage.add(d.noodles);
    boil(d);
    return d;
  },

  steps: [
    {
      title: 'Into the pot',
      hint: 'Drag or tap the noodles into the water',
      start() { this.drag = null; this.dropped = false; },
      async drop(d, ui) {
        if (this.dropped) return;
        this.dropped = true;
        this.drag = null;
        const { k } = d;
        ui.progress(0.5);
        k.tween(600, (e) => { d.noodles.rotation.y = 0.2 * (1 - e); });
        await k.fly(d.noodles, V(POT.x, IN_POT + 0.05, POT.z), 600, 0.9);
        for (let i = 0; i < 8; i++) k.puff(V(POT.x, 0.7, POT.z), 1.1, 0.9);
        await k.tween(260, (e) => { d.noodles.position.y = IN_POT + 0.05 - 0.05 * Math.sin(Math.PI * e); }, ease.out);
        ui.progress(1);
        k.fly(d.board, V(-4.6, 0, BLOCK.z + 0.6), 600, 0.2).then(() => { d.board.visible = false; });
        ui.next();
      },
      down(d, e) {
        if (this.dropped) return;
        const hit = d.k.pick(e, [d.noodles, d.board]);
        this.drag = { hit: !!hit, x: e.clientX, y: e.clientY, moved: false };
      },
      move(d, e) {
        const g = this.drag;
        if (!g || this.dropped) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
        if (!g.moved || !g.hit) return;
        const p = d.k.point(e, 0.4);
        d.noodles.position.set(p.x, 0.4, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g || this.dropped) return;
        // A tap anywhere drops it in; a drag drops it if it ends near the pot.
        if (!g.moved || !g.hit || flat(d.noodles.position, POT) < 1.9) this.drop(d, ui);
        else d.k.fly(d.noodles, V(BLOCK.x, 0.08, BLOCK.z), 350, 0.3);
      },
      skip(d, ui) { this.drop(d, ui); }
    },
    {
      title: 'Loosen the noodles',
      hint: 'Stir in circles',
      async start(d) {
        d.stir = 0;
        this.last = null;
        d.sticks2 = RM.cookSticks();
        d.sticks2.scale.setScalar(0.001);
        d.k.stage.add(d.sticks2);
        this.placeSticks(d, -0.6);
        await pop(d.k, d.sticks2, 1, 420);
      },
      placeSticks(d, a) {
        const r = 0.42;
        d.sticks2.position.set(POT.x + Math.cos(a) * r, 0.42, POT.z + Math.sin(a) * r);
        d.sticks2.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.5); return Math.atan2(p.z - POT.z, p.x - POT.x); },
      apply(d, ui) {
        const t = Math.min(1, d.stir);
        ui.progress(t);
        pose(d, 'block', 'loose', ease.inOut(Math.min(1, t * 1.15)));
        d.noodleMat.color.setHex(RM.R.noodle).lerp(new THREE.Color(RM.R.cooked), t);
        d.pot.userData.water.material.color.setHex(RM.R.water).lerp(new THREE.Color(RM.R.cloudy), t);
        this.placeSticks(d, -0.6 - d.noodles.rotation.y);
        if (t >= 1 && !d.loosened) { d.loosened = true; this.finish(d, ui); }
      },
      async finish(d, ui) {
        await d.k.fly(d.sticks2, V(4.6, 0, -0.6), 500, 0.4);
        d.sticks2.visible = false;
        ui.next();
      },
      down(d, e) { this.last = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.last == null || d.loosened) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        d.noodles.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2);
        this.apply(d, ui);
      },
      up() { this.last = null; },
      // Two fingers turning on the screen stir the pot too.
      twist(d, a, ui) {
        if (d.loosened) return;
        d.noodles.rotation.y -= a * 1.5;
        d.stir += Math.abs(a) * 1.5 / (Math.PI * 2 * 2);
        this.apply(d, ui);
      },
      async skip(d, ui) {
        if (d.loosened) return;
        this.last = null;
        const from = d.stir;
        await d.k.tween(1000, (e) => { d.stir = from + (1 - from) * e; d.noodles.rotation.y -= 0.1; this.apply(d, ui); });
      }
    },
    {
      title: 'Drain into the bowl',
      hint: 'Drag the pot down to the bowl',
      async start(d) {
        this.drag = null;
        this.pull = 0;
        this.drained = false;
        d.bowl = RM.ramenBowl();
        d.bowl.position.copy(BOWL);
        d.bowl.scale.setScalar(0.001);
        d.k.stage.add(d.bowl);
        // Slide the pot back a little to make room for the bowl.
        const p0 = d.pot.position.clone(), n0 = d.noodles.position.clone();
        d.k.tween(450, (e) => {
          if (this.pull || this.drained) return;
          d.pot.position.lerpVectors(p0, POT_BACK, e);
          d.noodles.position.set(n0.x, n0.y, n0.z + (POT_BACK.z - p0.z) * e);
        });
        await pop(d.k, d.bowl, 1, 480);
      },
      // The pot follows the finger toward the bowl, tipping as it goes.
      setPull(d, t, ui) {
        this.pull = t;
        ui.progress(t * 0.6);
        d.pot.position.set(POT_BACK.x, 0.9 * t, POT_BACK.z + 0.6 * t);
        d.pot.rotation.x = 0.45 * t;
        d.noodles.position.set(POT_BACK.x, IN_POT + 0.9 * t, POT_BACK.z + 0.6 * t + 0.12 * t);
      },
      async drain(d, ui) {
        if (this.drained) return;
        this.drained = true;
        this.drag = null;
        const { k } = d;
        const p0 = d.pot.position.clone(), r0 = d.pot.rotation.x, ny = d.noodles.rotation.y;
        const n0 = d.noodles.position.clone();
        k.tween(520, (e) => {
          d.pot.position.lerpVectors(p0, V(POT_BACK.x, 1.1, BOWL.z - 1.35), e);
          d.pot.rotation.x = lerp(r0, 1.15, e);
          d.noodles.position.lerpVectors(n0, V(POT_BACK.x, 1.2, BOWL.z - 0.9), e);
        });
        await wait(420);
        k.tickers.delete(d.boil);
        for (const b of d.pot.userData.bubbles) b.visible = false;
        k.tween(620, (e) => { pose(d, 'loose', 'nest', e); d.noodles.rotation.y = ny * (1 - e); });
        await k.fly(d.noodles, BOWL.clone(), 620, 0.3, ease.out);
        ui.progress(0.85);
        for (let i = 0; i < 10; i++) k.puff(V(BOWL.x, 0.9, BOWL.z), 1.4, 1);
        k.tween(220, (e) => d.pot.userData.water.scale.setScalar(Math.max(0.001, 1 - e)));
        // The bundles now live on the table so they can be picked and eaten one by one.
        for (const b of d.bundles) k.stage.attach(b);
        const pp = d.pot.position.clone();
        k.tween(600, (e) => { d.pot.rotation.x = 1.15 * (1 - e); });
        await k.fly(d.pot, V(-4.8, 0, pp.z), 600, 0.4);
        d.pot.visible = false;
        ui.progress(1);
        ui.next();
      },
      down(d, e) { if (!this.drained) this.drag = { y: e.clientY, x: e.clientX, from: this.pull }; },
      move(d, e, ui) {
        const g = this.drag;
        if (!g || this.drained) return;
        const t = Math.max(0, Math.min(1, g.from + (e.clientY - g.y) / 150));
        this.setPull(d, t, ui);
        if (t >= 1) this.drain(d, ui);
      },
      async up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g || this.drained) return;
        if (this.pull > 0.55) return this.drain(d, ui);
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) ui.hint('Drag the pot down toward the bowl');
        const from = this.pull;
        await d.k.tween(260, (k) => { if (!this.drained && !this.drag) this.setPull(d, from * (1 - k), ui); }, ease.out);
      },
      // A quick flick down the screen tips the pot all the way.
      flick(d, v, ui) { if (!this.drained && v.vy > 0 && Math.abs(v.vy) > Math.abs(v.vx)) this.drain(d, ui); },
      async skip(d, ui) {
        if (this.drained) return;
        this.drag = null;
        const from = this.pull;
        await d.k.tween(380, (e) => this.setPull(d, from + (1 - from) * e, ui));
        this.drain(d, ui);
      }
    },
    {
      title: 'Pour the broth',
      hint: 'Press and hold to pour',
      hintTilt: 'Tilt your phone to pour the broth',
      async start(d) {
        this.pour = 0;
        this.lean = 0;
        this.held = false;
        this.finished = false;
        const u = d.bowl.userData;
        u.setLevel(0.16);
        u.broth.visible = true;
        u.broth.scale.setScalar(0.001);
        d.jug = RM.jug();
        d.jug.position.set(1.95, 0, BOWL.z - 0.6);
        d.jug.rotation.y = 0.25;
        d.jug.scale.setScalar(0.001);
        d.stream = RM.stream();
        d.k.stage.add(d.jug, d.stream);
        await pop(d.k, d.jug, 1.1);
        d.k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
      },
      pourTick(d, dt) {
        const j = d.jug, u = d.bowl.userData;
        // Holding pours fully; tilting the phone pours as far as it leans.
        const target = this.finished ? 0 : this.held ? 1 : Math.min(1, this.lean * 1.6);
        j.userData.tilt = (j.userData.tilt || 0) + (target - (j.userData.tilt || 0)) * Math.min(1, dt * 7);
        const t = j.userData.tilt;
        j.position.set(1.95 - 0.8 * t, 1.05 * t, BOWL.z - 0.6 + 0.1 * t);
        j.rotation.set(0, 0.25 * (1 - t), 1.75 * t);
        const pouring = !this.finished && t > 0.8 && this.pour < 1;
        d.stream.visible = pouring;
        if (pouring) {
          this.pour = Math.min(1, this.pour + dt / 2.2);
          this.ui.progress(this.pour);
          const y = lerp(0.16, LEVEL, ease.out(this.pour));
          u.setLevel(y);
          const tip = j.userData.tip.getWorldPosition(V(0, 0, 0));
          const h = Math.max(0.05, tip.y - y - BOWL.y);
          d.stream.position.set(tip.x, y + h / 2, tip.z);
          d.stream.scale.set(1, h, 1);
          if (Math.random() < dt * 8) d.k.puff(V(BOWL.x, y + 0.3, BOWL.z), 1.2, 0.8);
          if (this.pour >= 1) this.finish(d);
        }
      },
      async finish(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        d.stream.visible = false;
        await wait(450);
        d.k.tickers.delete(this.tick);
        await d.k.fly(d.jug, V(4.6, 0, 0.8), 500, 0.2);
        d.jug.visible = false;
        this.ui.next();
      },
      down() { this.held = true; },
      up() { this.held = false; },
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      skip() { this.held = true; },
      end() { this.held = false; this.lean = 0; }
    },
    {
      title: 'Add the toppings',
      hint: 'Tap each topping',
      async start(d) {
        d.board2 = RM.board(4.5, 0.95);
        d.board2.position.set(0, 0, BOARD_Z);
        d.board2.scale.setScalar(0.001);
        d.k.stage.add(d.board2);
        pop(d.k, d.board2, 1, 420);
        await wait(150);
        for (const t of TOPPINGS) {
          const m = make(t.kind);
          m.userData = { kind: t.kind, to: V(BOWL.x + t.to[0], t.to[1], BOWL.z + t.to[2]), rot: t.rot };
          m.position.set(t.x, t.kind === 'egg' ? 0.28 : 0.1, BOARD_Z + (t.kind === 'nori' ? 0.39 : 0));
          if (t.kind === 'nori') m.rotation.x = -Math.PI / 2;
          if (t.kind === 'egg') m.rotation.y = 0.3;
          m.scale.setScalar(0.001);
          m.add(RM.hitArea(0.3, 0.4, 0.1));
          d.k.stage.add(m);
          d.toppings.push(m);
          pop(d.k, m);
          await wait(70);
        }
      },
      async place(d, m, ui) {
        m.userData.placed = true;
        const left = d.toppings.filter((x) => !x.userData.placed).length;
        ui.progress(1 - left / TOPPINGS.length);
        const r0 = m.rotation.clone(), [rx, ry, rz] = m.userData.rot;
        d.k.tween(480, (e) => m.rotation.set(lerp(r0.x, rx, e), lerp(r0.y, ry, e), lerp(r0.z, rz, e)));
        await d.k.fly(m, m.userData.to, 480, 0.9);
        if (!left && !d.topped) {
          d.topped = true;
          d.k.fly(d.board2, V(0, 0, -4.8), 500, 0.2).then(() => { d.board2.visible = false; });
          ui.next();
        }
      },
      down(d, e, ui) {
        const p = d.k.point(e, 0.1);
        let best = null, bd = 0.9;
        for (const m of d.toppings) {
          if (m.userData.placed) continue;
          const dist = flat(p, m.position);
          if (dist < bd) { bd = dist; best = m; }
        }
        if (best) this.place(d, best, ui);
      },
      async skip(d, ui) {
        for (const m of d.toppings.filter((x) => !x.userData.placed)) { this.place(d, m, ui); await wait(120); }
      }
    },
    {
      title: 'Spring onions',
      hint: 'Drag across the bowl to sprinkle',
      hintTilt: 'Shake your phone to sprinkle, or drag across the bowl',
      async start(d) {
        this.last = null;
        this.down_ = false;
        d.onionDish = RM.smallDish();
        d.onionDish.position.set(1.95, 0, -0.45);
        for (let i = 0; i < 14; i++) {
          const m = new THREE.Mesh(d.onionKit.geo, d.onionKit.mats[i % 3 ? 0 : 1]);
          m.position.set(rand(-0.18, 0.18), 0.1 + rand(0, 0.05), rand(-0.18, 0.18));
          m.rotation.set(Math.PI / 2 + rand(-0.6, 0.6), 0, rand(-0.5, 0.5));
          d.onionDish.add(m);
        }
        d.onionDish.scale.setScalar(0.001);
        d.k.stage.add(d.onionDish);
        await pop(d.k, d.onionDish, 1.3);
      },
      sprinkle(d, p, ui) {
        const b = inBowl(p);
        if (b.r > 1.25) return;
        dropRing(d, b.x, b.z);
        if (Math.random() < 0.6) { const c = inBowl({ x: b.x + rand(-0.18, 0.18), z: b.z + rand(-0.18, 0.18) }); dropRing(d, c.x, c.z); }
        ui.progress(Math.min(1, d.rings.length / ONIONS));
        if (d.rings.length >= ONIONS && !d.sprinkled) { d.sprinkled = true; this.finish(d, ui); }
      },
      async finish(d, ui) {
        this.down_ = false;
        await wait(450);
        await d.k.fly(d.onionDish, V(4.6, 0, -1.2), 500, 0.2);
        d.onionDish.visible = false;
        ui.next();
      },
      down(d, e, ui) {
        if (d.sprinkled) return;
        this.down_ = true;
        const p = d.k.point(e, 0.6);
        this.last = p;
        this.sprinkle(d, p, ui);
      },
      move(d, e, ui) {
        if (!this.down_ || d.sprinkled) return;
        const p = d.k.point(e, 0.6);
        if (this.last && flat(p, this.last) < 0.16) return;
        this.last = p;
        this.sprinkle(d, p, ui);
      },
      up() { this.down_ = false; this.last = null; },
      // Each shake scatters a pinch of rings across the bowl.
      shake(d, strength, ui) {
        if (d.sprinkled) return;
        for (let i = 0; i < Math.round(2 + strength * 2); i++) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.95;
          this.sprinkle(d, V(BOWL.x + Math.cos(a) * r, 0, BOWL.z + Math.sin(a) * r), ui);
        }
      },
      async skip(d, ui) {
        this.down_ = false;
        for (let i = 0; !d.sprinkled && i < 60; i++) {
          const a = i * 0.9, r = 0.85 * Math.abs(Math.sin(i * 0.37));
          this.sprinkle(d, V(BOWL.x + Math.cos(a) * r, 0, BOWL.z + Math.sin(a) * r), ui);
          await wait(45);
        }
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
    const d = { k, toppings: [], rings: [], onionKit: RM.onionKit() };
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
    for (const t of TOPPINGS) {
      const m = make(t.kind);
      m.userData = { kind: t.kind, placed: true };
      m.position.set(BOWL.x + t.to[0], t.to[1], BOWL.z + t.to[2]);
      m.rotation.set(...t.rot);
      m.add(RM.hitArea(0.3, 0.4, 0.1));
      k.stage.add(m);
      d.toppings.push(m);
    }
    for (let i = 0; i < ONIONS; i++) {
      const a = i * 2.4, r = 0.9 * Math.sqrt((i + 0.5) / ONIONS);
      dropRing(d, BOWL.x + Math.cos(a) * r, BOWL.z + Math.sin(a) * r, true);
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
    if (isNoodles) k.tween(320, (e) => piece.scale.set(1 - 0.35 * e, 1 + 0.6 * e, 1 - 0.35 * e));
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
