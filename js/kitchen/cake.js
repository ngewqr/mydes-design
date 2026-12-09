// Birthday cake: stir the batter, pour it into the tin, bake it, ice it, shake on sprinkles, then
// add the candles and light them. Before eating, blow the candles out and the cake is cut into slices.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as CM from './cake-models.js';
import { R, RF, TOP, K } from './cake-models.js';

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

// A world point in cake space (the cake may have been spun on its turntable).
function toLocal(d, p) {
  const th = d.cake ? d.cake.rotation.y : 0, x = p.x - CENTER.x, z = p.z - CENTER.z;
  return { x: x * Math.cos(th) - z * Math.sin(th), z: x * Math.sin(th) + z * Math.cos(th) };
}

// Where the top of the cake is, in world space.
const topY = () => CENTER.y + ON_PLATE + TOP;

// ---------- Shared pieces ----------

function addPlate(d) {
  d.plate = M.plate(1.5);
  d.plate.position.copy(CENTER);
  d.k.stage.add(d.plate);
}

function addIcing(d, full) {
  d.icing = CM.icing();
  d.cake.add(d.icing);
  if (full) {
    const { top, side } = d.icing.userData;
    for (let x = 16; x < 256; x += 28) for (let y = 16; y < 256; y += 28) CM.dab(top.material.map, x + (y % 3) * 4, y, 24);
    for (let x = 0; x < 512; x += 30) CM.band(side.material.map, x, 20);
  }
}

function addRosettes(d, animate) {
  d.rosettes = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = CM.rosette(i % 2 ? K.cream : K.icing);
    r.position.set(Math.cos(a) * (RF - 0.13), TOP, Math.sin(a) * (RF - 0.13));
    r.rotation.y = -a;
    d.cake.add(r);
    d.rosettes.push(r);
    if (animate) { r.scale.setScalar(0.001); setTimeout(() => pop(d.k, r, 1, 320), i * 45); }
  }
}

function addSprinkle(d, x, z) {
  const s = CM.sprinkle(d.sprinkles.length);
  s.position.set(x, TOP + 0.022, z);
  d.cake.add(s);
  d.sprinkles.push(s);
  return s;
}

function addCandle(d, i) {
  const c = CM.candle(i, d.k.puffTex);
  c.position.set(SPOTS[i].x, TOP - 0.05, SPOTS[i].z);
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
  const d = { k, candles: [], sprinkles: [], rosettes: [], slices: [], lit: false, cut: false };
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
    const low = c.y + 0.02, high = c.y + TOP + 0.5;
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
    for (let i = 0; i < 8; i++) {
      const s = CM.slice(CUT0 + (i * Math.PI) / 4, CUT0 + ((i + 1) * Math.PI) / 4);
      d.cake.add(s);
      d.slices.push(s);
    }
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
      hint: 'Stir in circles',
      start(d) { d.stir = 0; this.lastAngle = null; this.done = false; },
      spoonAt(d, a) {
        d.spoon.position.set(Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42);
        d.spoon.rotation.y = -a;
      },
      angleAt(d, e) { const p = d.k.point(e, 0.5); return Math.atan2(p.z - CENTER.z, p.x - CENTER.x); },
      apply(d, ui) {
        const t = Math.min(1, d.stir);
        ui.progress(t);
        const { bits, mound } = d.batter.userData;
        bits.children.forEach((b, i) => {
          const s = Math.max(0.001, 1 - t * 1.3 + (i % 5) * 0.03);
          b.scale.setScalar(s * (b.userData.s || (b.userData.s = b.scale.x)));
          const h = b.userData.home;
          b.position.set(h.x * (1 - t * 0.6), h.y + t * 0.08, h.z * (1 - t * 0.6));
        });
        mound.material.color.setHex(K.flour).lerp(new THREE.Color(K.batter), clamp(t * 1.2));
        mound.scale.set(0.95, 0.3 + t * 0.12, 0.95);
        if (t >= 1 && !this.done) { this.done = true; ui.next(); }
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
        d.batter.userData.bits.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      up() { this.lastAngle = null; },
      async skip(d, ui) {
        if (this.done) return;
        const from = d.stir;
        let a = 0;
        await d.k.tween(1000, (e) => {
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
      hint: 'Press and hold to pour',
      hintTilt: 'Tilt your phone to pour, or press and hold',
      async start(d, ui) {
        const { k } = d;
        this.held = false; this.auto = false; this.pour = 0; this.tip = 0; this.lean = 0; this.finished = false; this.ready = false;
        k.tween(300, (e) => d.spoon.scale.setScalar(Math.max(0.001, 1 - e))).then(() => { d.spoon.visible = false; });
        k.tween(600, (e) => d.bowl.scale.setScalar(1.45 - 0.45 * e));
        k.fly(d.bowl, BOWL_REST, 600, 0.4);
        d.tin = CM.tin();
        d.tin.position.copy(TIN);
        d.tin.scale.setScalar(0.001);
        d.cake = CM.cake();
        d.cake.position.set(TIN.x, 0.04, TIN.z);
        d.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1, 12), M.mat(K.batter, { roughness: 0.5 }));
        d.stream.visible = false;
        k.stage.add(d.tin, d.cake, d.stream);
        await pop(k, d.tin, 1, 500);
        this.ready = true;
        k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      pourTick(d, ui, dt) {
        const b = d.bowl;
        const want = this.finished ? 0 : (this.held || this.auto) ? 1 : clamp((this.lean - 0.15) / 0.35);
        this.tip += (want - this.tip) * Math.min(1, dt * 6);
        const t = this.tip;
        const P = V(TIN.x - 1.22, 1.5, TIN.z);
        b.position.lerpVectors(BOWL_REST, P, t);
        b.position.y += Math.sin(Math.PI * t) * 0.3;
        b.rotation.z = -0.85 * t;
        const { sponge } = d.cake.userData;
        const pouring = want > 0.85 && t > 0.8 && this.pour < 1;
        if (pouring) {
          this.pour = Math.min(1, this.pour + dt / 2.2);
          ui.progress(this.pour);
          sponge.visible = true;
          sponge.scale.y = 0.02 + 0.5 * this.pour;
          const { mound, bits } = d.batter.userData;
          bits.visible = false;
          mound.scale.y = 0.42 * (1 - 0.8 * this.pour);
          if (this.pour >= 1) this.finish(d, ui);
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
      },
      async finish(d, ui) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        await wait(700);
        d.k.tickers.delete(this.tick);
        ui.next();
      },
      down() { this.held = true; },
      up() { this.held = false; },
      // Tipping the phone any way tips the bowl.
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      skip() { this.auto = true; },
      end(d) { this.lean = 0; this.held = false; this.auto = false; if (this.tick) d.k.tickers.delete(this.tick); d.stream.visible = false; }
    },

    {
      title: 'Bake it',
      hint: 'Press and hold to bake',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'setup'; this.held = false; this.auto = false; this.heat = 0; d.bake = 0; this.done = false;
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
        this.phase = 'hold';
        k.tickers.add(this.tick = (dt) => this.bakeTick(d, ui, dt));
      },
      bakeTick(d, ui, dt) {
        const on = (this.held || this.auto) && this.phase === 'hold';
        this.heat += ((on ? 1 : 0) - this.heat) * Math.min(1, dt * (on ? 4 : 2));
        d.lid.userData.coil.emissiveIntensity = this.heat * 3.2;
        d.oven.userData.light.intensity = this.heat * 7;
        if (on) this.addBake(d, ui, dt / 3.2);
        if (this.heat > 0.4 && Math.random() < dt * 6) {
          const a = Math.random() * Math.PI * 2;
          d.k.puff(V(CENTER.x + Math.cos(a) * 1.35, 1.5, CENTER.z + Math.sin(a) * 1.35), 0.2, 0.5);
        }
      },
      addBake(d, ui, amt) {
        if (this.phase !== 'hold') return;
        d.bake = Math.min(1, d.bake + amt);
        ui.progress(d.bake);
        const { sponge } = d.cake.userData;
        sponge.scale.y = 0.52 + 0.48 * ease.out(d.bake);
        sponge.material.color.setHex(K.batter).lerp(new THREE.Color(K.baked), d.bake);
        if (d.bake >= 1) this.reveal(d, ui);
      },
      async reveal(d, ui) {
        if (this.done) return;
        this.done = true;
        this.phase = 'done';
        await wait(400);
        for (let i = 0; i < 12; i++) d.k.puff(V(CENTER.x, 1.3, CENTER.z), 1.6, 1.1);
        await d.k.fly(d.lid, V(3.6, 0.3, -1.8), 700, 1.4);
        d.lid.visible = false;
        ui.next();
      },
      down(d, e, ui) { this.held = true; if (this.phase === 'hold') this.addBake(d, ui, 0.05); },
      up() { this.held = false; },
      skip() { this.auto = true; },
      end() { this.held = false; this.auto = false; }
    },

    {
      title: 'Ice the cake',
      hint: 'Drag over the cake, or twist two fingers to spin it',
      async start(d, ui) {
        const { k } = d;
        const bake = cake.steps[2];
        this.phase = 'setup'; this.drag = false; this.last = null; this.done = false; this.spin = 0; this.spinning = false;
        this.top = []; this.side = new Array(36).fill(false);
        const step = (RF * 2) / 14;
        for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) {
          const x = -RF + step * (i + 0.5), z = -RF + step * (j + 0.5);
          if (Math.hypot(x, z) < RF - 0.06) this.top.push({ x, z, on: false });
        }
        // Out of the oven and onto the plate.
        k.fly(d.oven, V(4.8, 0, -0.8), 600, 0.3).then(() => { if (bake.tick) k.tickers.delete(bake.tick); d.oven.visible = false; d.oven.userData.light.intensity = 0; });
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
        this.phase = 'paint';
      },
      // Ice the spot under the pointer: the top, and the side too when near the edge.
      paint(d, p) { const l = toLocal(d, p); this.paintLocal(d, l.x, l.z); },
      paintLocal(d, lx, lz) {
        const dist = Math.hypot(lx, lz);
        const { top, side } = d.icing.userData;
        const br = 0.3;
        if (dist < RF + 0.2) {
          CM.dab(top.material.map, (lx / RF + 1) * 128, (lz / RF + 1) * 128, (br / (2 * RF)) * 256);
          for (const c of this.top) if (!c.on && Math.hypot(c.x - lx, c.z - lz) < br) c.on = true;
        }
        if (dist > R * 0.66 && dist < RF + 1) {
          let u = Math.atan2(lx, lz) / (Math.PI * 2);
          if (u < 0) u += 1;
          const hw = 0.34 / RF;
          CM.band(side.material.map, u * 512, (hw / (Math.PI * 2)) * 512);
          for (let i = 0; i < 36; i++) {
            let da = Math.abs((i + 0.5) / 36 - u);
            da = Math.min(da, 1 - da) * Math.PI * 2;
            if (da < hw * 0.9) this.side[i] = true;
          }
        }
      },
      coverage() {
        const t = this.top.filter((c) => c.on).length / this.top.length;
        const s = this.side.filter(Boolean).length / this.side.length;
        return 0.6 * t + 0.4 * s;
      },
      stroke(d, p, ui) {
        if (this.last) {
          const n = Math.ceil(flat(p, this.last) / 0.08);
          for (let i = 1; i <= n; i++) this.paint(d, this.last.clone().lerp(p, i / n));
        } else this.paint(d, p);
        this.last = p.clone();
        d.bag.position.set(p.x, topY() + 0.06, p.z);
        const c = this.coverage();
        ui.progress(c / 0.9);
        if (c >= 0.9) this.finish(d, ui);
      },
      async finish(d, ui) {
        if (this.done) return;
        this.done = true;
        this.phase = 'done';
        this.drag = false;
        const { k } = d;
        const left = this.top.filter((c) => !c.on);
        const sides = this.side.map((on, i) => (on ? -1 : i)).filter((i) => i >= 0);
        let n = 0, m = 0;
        await k.tween(500, (e) => {
          while (n < left.length * e) { const c = left[n++]; this.paintLocal(d, c.x, c.z); }
          while (m < sides.length * e) {
            const a = ((sides[m++] + 0.5) / 36) * Math.PI * 2;
            this.paintLocal(d, Math.sin(a) * RF, Math.cos(a) * RF);
          }
        });
        ui.progress(1);
        k.fly(d.bag, V(4.4, 1, 1.4), 500, 0.4).then(() => { d.bag.visible = false; });
        addRosettes(d, true);
        await wait(14 * 45 + 350);
        ui.next();
      },
      // Two fingers spin the cake on its plate like a turntable; the bag stays put and pipes a spiral.
      spinAt() { const r = RF * 0.92 - ((this.spin / (Math.PI * 2)) % 3) * 0.36; return V(CENTER.x + 0.15, 0, CENTER.z + Math.max(0.05, r)); },
      twoDown(d) {
        if (this.phase !== 'paint') return;
        this.drag = false;
        this.spinning = true;
        const p = this.spinAt();
        d.k.fly(d.bag, V(p.x, topY() + 0.06, p.z), 250, 0.2);
      },
      twist(d, da, ui) {
        if (this.phase !== 'paint' || !this.spinning) return;
        d.cake.rotation.y -= da;
        d.plate.rotation.y -= da;
        this.spin += Math.abs(da);
        const p = this.spinAt();
        d.bag.position.set(p.x, topY() + 0.06, p.z);
        this.last = null;
        this.paint(d, p);
        const c = this.coverage();
        ui.progress(c / 0.9);
        if (c >= 0.9) this.finish(d, ui);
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
        this.stroke(d, d.k.point(e, topY()), ui);
      },
      move(d, e, ui) { if (this.drag && this.phase === 'paint') this.stroke(d, d.k.point(e, topY()), ui); },
      up(d) {
        if (!this.drag) return;
        this.drag = false;
        if (this.phase === 'paint') d.k.fly(d.bag, TOOL_HOME, 350, 0.2);
      },
      async skip(d, ui) {
        while (this.phase === 'setup') await wait(60);
        if (this.phase !== 'paint') return;
        this.phase = 'auto';
        this.drag = false;
        this.last = null;
        await d.k.tween(1500, (e) => {
          if (this.done) return;
          const a = e * Math.PI * 2 * 3.2, r = (RF + 0.15) * (1 - e * 0.95);
          this.stroke(d, V(CENTER.x + Math.cos(a) * r, 0, CENTER.z + Math.sin(a) * r), ui);
        }, ease.linear);
        this.finish(d, ui);
      }
    },

    {
      title: 'Add sprinkles',
      hint: 'Drag across the cake',
      hintTilt: 'Shake your phone, or drag across the cake',
      async start(d) {
        this.phase = 'setup'; this.drag = false; this.last = null; this.dist = 0; this.done = false; this.count = 0; this.overCake = false;
        d.shaker = CM.shaker();
        d.shaker.position.copy(TOOL_HOME).add(V(0, 0.3, 0));
        d.shaker.scale.setScalar(0.001);
        d.k.stage.add(d.shaker);
        await pop(d.k, d.shaker);
        this.phase = 'shake';
      },
      // One sprinkle falls from the shaker onto the icing near p.
      drop(d, p, ui) {
        const l = toLocal(d, p);
        let lx = l.x + (Math.random() - 0.5) * 0.45, lz = l.z + (Math.random() - 0.5) * 0.45;
        const r = Math.hypot(lx, lz), max = RF - 0.3;
        if (r > max) { lx *= max / r; lz *= max / r; }
        const s = addSprinkle(d, lx, lz);
        const y1 = s.position.y;
        s.position.y = y1 + 0.9;
        d.k.tween(380 + Math.random() * 200, (e) => { s.position.y = y1 + 0.9 * (1 - e); }, easeIn);
        this.count++;
        ui.progress(this.count / SPRINKLE_GOAL);
        if (this.count >= SPRINKLE_GOAL) this.finish(d, ui);
      },
      trail(d, p, ui) {
        d.shaker.position.set(p.x, topY() + 1.05, p.z);
        d.shaker.rotation.z = Math.sin(performance.now() / 40) * 0.25;
        if (this.last) this.dist += flat(p, this.last);
        else this.dist += 0.1;
        this.last = p.clone();
        while (this.dist > 0.09 && !this.done) { this.dist -= 0.09; this.drop(d, p, ui); }
      },
      async finish(d, ui) {
        if (this.done) return;
        this.done = true;
        this.phase = 'done';
        await wait(600);
        d.k.fly(d.shaker, V(4.4, 1.2, 1.2), 500, 0.4).then(() => { d.shaker.visible = false; });
        ui.next();
      },
      // A shake of the phone shakes the jar: a burst of sprinkles all over.
      async shake(d, strength, ui) {
        if (this.phase !== 'shake' || this.drag) return;
        const n = Math.round(4 + strength * 4);
        if (!this.overCake) { this.overCake = true; d.k.fly(d.shaker, V(CENTER.x + 0.2, topY() + 1.05, CENTER.z), 250, 0.2); }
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
        this.trail(d, d.k.point(e, topY()), ui);
      },
      move(d, e, ui) { if (this.drag && this.phase === 'shake') this.trail(d, d.k.point(e, topY()), ui); },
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
        while (!this.done) {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (RF - 0.3);
          this.drop(d, V(CENTER.x + Math.cos(a) * r, 0, CENTER.z + Math.sin(a) * r), ui);
          await wait(12);
        }
      }
    },

    {
      title: 'Candles on top',
      hint: 'Tap each spot to add a candle',
      async start(d, ui) {
        const { k } = d;
        this.phase = 'place'; this.held = false; this.auto = false; this.lightT = 0; this.placed = 0; this.done = false; this.struck = false;
        this.markers = SPOTS.map((s) => {
          const m = CM.spotMarker();
          m.position.set(s.x, TOP + 0.03, s.z);
          m.scale.setScalar(0.001);
          d.cake.add(m);
          pop(k, m, 1, 300);
          return m;
        });
        k.tickers.add(this.pulse = (dt, now) => this.markers.forEach((m, i) => { m.material.opacity = 0.55 + 0.35 * Math.sin(now / 220 + i); }));
        k.tickers.add(this.tick = (dt) => this.lightTick(d, ui, dt));
      },
      async place(d, i, ui) {
        const { k } = d;
        const m = this.markers[i];
        m.userData.used = true;
        k.tween(200, (e) => m.scale.setScalar(Math.max(0.001, 1 - e))).then(() => { m.visible = false; });
        const c = addCandle(d, i);
        const end = c.position.clone();
        c.position.copy(V(2.2, 0.4, 1.6).sub(d.cake.position));
        this.placed++;
        ui.progress(this.placed * 0.1);
        await k.fly(c, end, 480, 1.1);
        await k.tween(160, (e) => c.scale.set(1 + 0.15 * Math.sin(Math.PI * e), 1 - 0.12 * Math.sin(Math.PI * e), 1 + 0.15 * Math.sin(Math.PI * e)));
        if (this.placed === SPOTS.length && this.phase === 'place') this.matchIn(d, ui);
      },
      async matchIn(d, ui) {
        this.phase = 'match';
        d.k.tickers.delete(this.pulse);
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
        const per = 0.6, n = d.candles.length;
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
        if (this.lightT >= n * per) this.finish(d, ui);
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
          const p = toLocal(d, d.k.point(e, topY()));
          let best = -1, bd = 1.1;
          SPOTS.forEach((s, i) => {
            if (this.markers[i].userData.used) return;
            const dist = Math.hypot(p.x - s.x, p.z - s.z);
            if (dist < bd) { bd = dist; best = i; }
          });
          if (best >= 0) this.place(d, best, ui);
        } else this.held = true;
      },
      up() { this.held = false; },
      async skip(d, ui) {
        for (let i = 0; i < SPOTS.length; i++) {
          if (this.phase !== 'place') break;
          if (this.markers[i].userData.used) continue;
          this.place(d, i, ui);
          await wait(150);
        }
        this.auto = true;
      },
      end(d) {
        this.held = false; this.auto = false;
        d.k.tickers.delete(this.pulse);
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
