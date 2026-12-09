// Pancakes: whisk the batter, pour three onto a hot pan, flip them when they bubble, stack them on
// a plate, add butter and maple syrup, top with berries. Eaten wedge by wedge with a knife and fork.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as PM from './pancakes-models.js';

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
const TOPY = BASE + STEP * 2 + H;      // top of the stack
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
  d.syrup = new THREE.Group();
  d.syrup.position.y = TOPY + 0.004;
  for (let w = 0; w < 6; w++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.74, R * 0.74, 0.022, 12, 1, false, w * S, S), m);
    s.position.y = 0.012;
    s.userData.phiC = (w + 0.5) * S;
    s.castShadow = true;
    d.syrup.add(s);
  }
  d.syrup.scale.set(0.05, 1, 0.05);
  d.stack.add(d.syrup);
  d.drips = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const len = 0.08 + (i % 3) * 0.07;
    const g = new THREE.Group();
    g.position.set(Math.sin(a) * (R - 0.004), TOPY - 0.045, Math.cos(a) * (R - 0.004));
    g.rotation.y = a;
    g.userData = { byPos: true, phiC: a, at: 0.35 + (i % 4) * 0.1 };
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

function setSyrup(d, t) {
  const s = 0.05 + 0.95 * Math.min(1, t * 1.6);
  d.syrup.scale.set(s, 1, s);
  for (const g of d.drips) {
    const u = THREE.MathUtils.clamp((t - g.userData.at) / 0.35, 0, 1);
    g.scale.set(1, Math.max(0.001, u), 1);
  }
  const p = THREE.MathUtils.clamp((t - 0.6) / 0.4, 0, 1);
  d.puddle.visible = p > 0;
  d.puddle.scale.set(0.88 + 0.12 * p, 1, 0.88 + 0.12 * p);
}

function meltButter(d, t) {
  const b = 1 / SERVE_S;
  d.butter.scale.set(b * (1 + 0.35 * t), b * (1 - 0.6 * t), b * (1 + 0.35 * t));
}

function placeBerry(d, w, berry) {
  const phi = (w + 0.5) * S;
  berry.position.set(Math.sin(phi) * 0.36, TOPY + 0.03, Math.cos(phi) * 0.36);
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
      title: 'Whisk the batter',
      hint: 'Stir in circles',
      start(d) {
        d.stir = 0;
        this.lastAngle = null;
        d.whisk = PM.whisk();
        d.whisk.scale.setScalar(0.001);
        d.k.stage.add(d.whisk);
        this.placeWhisk(d, -Math.PI / 4);
        pop(d.k, d.whisk, 1.2, 450);
      },
      placeWhisk(d, a) {
        const r = 0.55;
        d.whisk.position.set(BOWL.x + Math.cos(a) * r, 0.42, BOWL.z + Math.sin(a) * r);
        d.whisk.rotation.set(Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.6); return Math.atan2(p.z - BOWL.z, p.x - BOWL.x); },
      apply(d, ui) {
        const t = Math.min(1, d.stir);
        ui.progress(t);
        const { pool, flour, yolks, lumps } = d.mix.userData;
        pool.material.color.setHex(PM.P.milk).lerp(new THREE.Color(PM.P.batter), t);
        flour.scale.set(Math.max(0.001, 1 - t), Math.max(0.001, 0.5 * (1 - t * 1.1)), Math.max(0.001, 1 - t));
        yolks.forEach((y) => {
          const s = Math.max(0.001, 1 - t * 1.6);
          y.scale.set(s, 0.6 * s, s);
          y.position.copy(y.userData.home).multiplyScalar(1 - t * 0.5);
        });
        lumps.children.forEach((m, i) => m.scale.setScalar(Math.max(0.001, m.userData.s * (1 - t * 1.3 + (i % 6) * 0.03))));
        setLevel(d, -0.05 + 0.05 * t);
        if (t >= 1 && !d.mixed) { d.mixed = true; ui.next(); }
      },
      down(d, e) { this.lastAngle = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.lastAngle == null) return;
        const a = this.angleAt(d, e);
        let da = a - this.lastAngle;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.lastAngle = a;
        d.whiskA = a;
        this.placeWhisk(d, a);
        d.mix.userData.pool.rotation.z -= da;
        d.mix.userData.lumps.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      up() { this.lastAngle = null; },
      async skip(d, ui) {
        const from = d.stir;
        let a = d.whiskA ?? -Math.PI / 4;
        await d.k.tween(1100, (e) => {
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
      hint: 'Press and hold to pour',
      hintTilt: 'Tip the phone to pour, or press and hold',
      async start(d, ui) {
        const { k } = d;
        this.held = false;
        this.tipped = 0;
        this.m = 0;
        this.done = false;
        d.cur = 0;
        d.used = 0;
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
        for (let i = 0; i < 3; i++) {
          const pk = PM.pancake();
          pk.position.set(SPOTS[i].x, 0.062, SPOTS[i].z);
          pk.visible = false;
          d.panG.add(pk);
          d.pks.push(pk);
        }
        d.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 10), M.mat(PM.P.batter, { roughness: 0.3 }));
        d.stream.visible = false;
        k.stage.add(d.stream);
        k.tickers.add(d.cookTick = (dt) => this.cookTick(d, dt));
        await pop(k, d.panG, 1, 550);
        k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      // The pan cooks whatever is on it, and sizzles a little.
      cookTick(d, dt) {
        for (const pk of d.pks) {
          const u = pk.userData;
          if (!u.fill || u.stacked) continue;
          if (!u.flipped) u.cook = Math.min(1, u.cook + dt / 2.6);
          else u.cook2 = Math.min(1, u.cook2 + dt / 1.6);
          PM.cookPancake(pk);
          if (pk.parent === d.panG && Math.random() < dt * 2.2) {
            const w = pk.getWorldPosition(V(0, 0, 0));
            d.k.puff(V(w.x, 0.3, w.z), 0.7, 0.45);
          }
        }
      },
      pourTick(d, ui, dt) {
        const on = this.held || this.tipped > 0.35;
        const target = on && d.cur < 3 ? 1 : 0;
        this.m += (target - this.m) * Math.min(1, dt * 7);
        const i = Math.min(d.cur, 2);
        const at = spotWorld(i).add(V(0.12, 0.8, 0.02));
        const m = this.m;
        d.pivot.position.lerpVectors(d.restPivot, at, m);
        d.pivot.position.y += Math.sin(Math.PI * m) * 0.25;
        d.pivot.rotation.z = m * 1.15;
        const pouring = on && m > 0.85 && d.cur < 3;
        d.stream.visible = pouring;
        if (pouring) {
          const pk = d.pks[d.cur], u = pk.userData;
          pk.visible = true;
          u.fill = Math.min(1, u.fill + dt / 1.05);
          const f = u.fill;
          pk.scale.set(0.2 + 0.8 * f, 0.45 + 0.55 * f, 0.2 + 0.8 * f);
          d.used = Math.min(1, (d.cur + f) / 3);
          setLevel(d, d.used);
          ui.progress(d.used);
          // Stream from the bowl's lip down to the middle of the puddle.
          const lip = d.pivot.position.clone();
          const to = spotWorld(d.cur).add(V(0, 0.08 + H * f, 0));
          const dir = to.clone().sub(lip);
          d.stream.position.copy(lip).addScaledVector(dir, 0.5);
          d.stream.scale.set(1, dir.length(), 1);
          d.stream.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
          if (f >= 1) {
            d.cur++;
            d.k.puff(V(to.x, 0.3, to.z), 0.6, 0.6);
          }
        }
        if (d.cur >= 3 && !this.done && this.m < 0.05) {
          this.done = true;
          d.pivot.rotation.z = 0;
          d.k.tickers.delete(this.tick);
          ui.next();
        }
      },
      down() { this.held = true; },
      up() { this.held = false; },
      // Tipping the phone any way tips the bowl.
      tilt(d, t) { this.tipped = Math.hypot(t.x, t.y); },
      async skip() { this.held = true; },
      end() { this.held = false; this.tipped = 0; }
    },
    {
      title: 'Flip them',
      hint: 'Wait for bubbles, then flick up',
      start(d, ui) {
        this.swipe = null;
        d.flips = 0;
        this.said = false;
        d.k.tickers.add(this.tick = () => {
          if (!this.said && d.pks.some((p) => !p.userData.flipped && this.ready(p))) {
            this.said = true;
            ui.hint(ui.tilting ? 'Bubbles! Flick up, or shake the pan' : 'Bubbles! Flick up on each pancake');
          }
        });
      },
      ready(pk) { return pk.userData.cook >= 0.58; },
      async flip(d, pk, ui) {
        const { k } = d, u = pk.userData;
        u.flipped = true;
        const home = pk.position.clone();
        k.fly(pk, home, 720, 1.1);
        await k.tween(720, (e) => {
          u.body.rotation.x = -Math.PI * e;
          if (e > 0.5) u.bubbles.visible = false;
        });
        const w = pk.getWorldPosition(V(0, 0, 0));
        for (let i = 0; i < 4; i++) k.puff(V(w.x, 0.3, w.z), 0.8, 0.55);
        await k.tween(260, (e) => pk.scale.set(1 + 0.08 * Math.sin(Math.PI * e), 1 - 0.25 * Math.sin(Math.PI * e), 1 + 0.08 * Math.sin(Math.PI * e)));
        d.flips++;
        ui.progress(d.flips / 3);
        if (d.flips === 3 && !d.flippedAll) { d.flippedAll = true; ui.next(); }
      },
      tryFlip(d, p, ui) {
        const left = d.pks.filter((x) => !x.userData.flipped);
        if (!left.length) return;
        const near = (list) => list.reduce((a, b) => (flat(b.getWorldPosition(V(0, 0, 0)), p) < flat(a.getWorldPosition(V(0, 0, 0)), p) ? b : a));
        const ready = left.filter((x) => this.ready(x));
        const best = near(left);
        if (this.ready(best)) return this.flip(d, best, ui);
        if (ready.length && flat(near(ready).getWorldPosition(V(0, 0, 0)), p) < 1.2) return this.flip(d, near(ready), ui);
        ui.hint('Wait for the bubbles');
      },
      down(d, e) { this.swipe = { x: e.clientX, y: e.clientY, p: d.k.point(e, 0.1) }; },
      // A long slow swipe up flips too; a short quick one arrives as a flick just after up().
      up(d, e, ui) {
        const s = this.swipe;
        this.swipe = null;
        if (!s) return;
        if (s.y - e.clientY > 60) return this.tryFlip(d, s.p, ui);
        this.last = s;
        setTimeout(() => {
          if (this.last !== s) return;
          this.last = null;
          ui.hint(this.said ? 'Flick up to flip it' : 'Wait for bubbles, then flick up');
        }, 0);
      },
      flick(d, v, ui) {
        const s = this.last;
        this.last = null;
        if (s && v.vy < 0 && -v.vy > Math.abs(v.vx)) this.tryFlip(d, s.p, ui);
      },
      // Shaking the phone tosses the pan: the readiest pancake flips.
      shake(d, strength, ui) {
        const left = d.pks.filter((x) => !x.userData.flipped && !x.userData.flipping);
        if (!left.length) return;
        const p0 = d.panG.position.clone();
        d.k.tween(260, (e) => { d.panG.position.set(p0.x, p0.y + Math.sin(Math.PI * e) * 0.12, p0.z - Math.sin(Math.PI * e) * 0.15); }).then(() => d.panG.position.copy(p0));
        const best = left.reduce((a, b) => (b.userData.cook > a.userData.cook ? b : a));
        if (this.ready(best)) this.flip(d, best, ui);
        else ui.hint('Wait for the bubbles');
      },
      async skip(d, ui) {
        for (const pk of d.pks.filter((x) => !x.userData.flipped)) {
          const u = pk.userData;
          if (u.cook < 0.6) { const c0 = u.cook; await d.k.tween(350, (e) => { u.cook = c0 + (0.6 - c0) * e; }); }
          this.flip(d, pk, ui);
          await wait(260);
        }
      },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Stack them',
      hint: 'Tap or drag each pancake to the plate',
      async start(d) {
        const { k } = d;
        this.drag = null;
        this.ok = false;
        k.fly(d.pivot, V(5, 0.4, 2.2), 600, 0.4).then(() => { d.pivot.visible = false; });
        const p0 = d.panG.position.clone();
        k.tween(600, (e) => d.panG.position.lerpVectors(p0, PAN_BACK, e));
        Object.assign(d, newServe(k));
        d.serve.position.copy(PLATE);
        d.serve.scale.setScalar(0.001);
        await pop(k, d.serve, 1, 520);
        this.ok = true;
      },
      async place(d, pk, ui) {
        const { k } = d, u = pk.userData;
        u.stacked = true;
        const i = d.stacked++;
        k.stage.attach(pk);
        pk.scale.setScalar(1);
        await k.fly(pk, PLATE.clone().add(V(0, BASE + STEP * i, 0)), 520, 0.9);
        d.stack.attach(pk);
        k.tween(240, (e) => pk.scale.set(1 + 0.06 * Math.sin(Math.PI * e), 1 - 0.2 * Math.sin(Math.PI * e), 1 + 0.06 * Math.sin(Math.PI * e)));
        d.landed = (d.landed || 0) + 1;
        ui.progress(d.landed / 3);
        if (d.landed === 3 && !d.stackedAll) { d.stackedAll = true; ui.next(); }
      },
      down(d, e) {
        const left = d.pks.filter((x) => !x.userData.stacked);
        if (!left.length || !this.ok) return;
        let pk = d.k.pick(e, left);
        if (!pk) {
          const p = d.k.point(e, 0.1);
          pk = left.reduce((a, b) => (flat(b.getWorldPosition(V(0, 0, 0)), p) < flat(a.getWorldPosition(V(0, 0, 0)), p) ? b : a));
        }
        this.drag = { pk, x: e.clientX, y: e.clientY, moved: false };
      },
      move(d, e) {
        const g = this.drag;
        if (!g) return;
        if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) {
          g.moved = true;
          d.k.stage.attach(g.pk);
          g.home = g.pk.position.clone();
        }
        if (!g.moved) return;
        const p = d.k.point(e, 0.4);
        g.pk.position.set(p.x, 0.4, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g) return;
        if (!g.moved || flat(g.pk.position, PLATE) < 1.4) this.place(d, g.pk, ui);
        else d.k.fly(g.pk, g.home, 350, 0.3).then(() => d.panG.attach(g.pk));
      },
      async skip(d, ui) {
        while (!this.ok) await wait(100);
        if (this.drag && this.drag.moved) { this.place(d, this.drag.pk, ui); await wait(200); }
        this.drag = null;
        for (const pk of d.pks.filter((x) => !x.userData.stacked)) { this.place(d, pk, ui); await wait(220); }
      },
      end(d) { d.k.tickers.delete(d.cookTick); }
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
        this.finished = false;
        for (const pk of d.pks) PM.finishPancake(pk);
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
        const top = d.serve.localToWorld(V(0, TOPY + 0.04, 0));
        k.tween(500, (e) => { d.butter.rotation.y = 0.4 + 0.8 * e; });
        await k.fly(d.butter, top, 500, 0.8);
        d.stack.attach(d.butter);
        k.tween(260, (e) => meltButter(d, 0.15 * Math.sin(Math.PI * e)));
        shrink(k, d.saucer, 350);
        ui.progress(0.15);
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
        ui.progress(0.15 + 0.1 * Math.min(1, this.turn / 3));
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
        ui.progress(0.25);
        ui.hint(ui.tilting ? 'Tip the phone to pour the syrup' : 'Press and hold to pour the syrup');
        this.phase = 'syrup';
      },
      tilt(d, t) { this.tipped = Math.hypot(t.x, t.y); },
      pourTick(d, ui, dt) {
        const j = d.jug;
        const on = this.held || (this.tipped || 0) > 0.35;
        const target = on && this.phase === 'syrup' && !this.finished ? 1 : 0;
        j.userData.tilt = (j.userData.tilt || 0) + (target - (j.userData.tilt || 0)) * Math.min(1, dt * 7);
        const t = j.userData.tilt;
        j.position.set(JUG.x + (0.88 - JUG.x) * t, 1.45 * t, JUG.z + (SERVE.z - JUG.z) * t);
        j.rotation.z = 2.05 * t;
        if (this.phase === 'syrup' || this.phase === 'done') d.butterMelt = Math.min(1, (d.butterMelt || 0) + dt / 9);
        if (d.butter.parent === d.stack) meltButter(d, 0.15 + 0.5 * (d.butterMelt || 0));
        const pouring = on && t > 0.8 && this.pour < 1 && this.phase === 'syrup';
        d.stream.visible = pouring;
        if (pouring) {
          this.pour = Math.min(1, this.pour + dt / 2.3);
          setSyrup(d, this.pour);
          ui.progress(0.25 + 0.75 * this.pour);
          const tip = j.localToWorld(V(0, 0.98, 0));
          const to = d.serve.localToWorld(V(0, TOPY + 0.02, 0));
          const dir = to.clone().sub(tip);
          d.stream.material.color.setHex(PM.P.syrup);
          d.stream.position.copy(tip).addScaledVector(dir, 0.5);
          d.stream.scale.set(0.7, dir.length(), 0.7);
          d.stream.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
          if (this.pour >= 1) this.finish(d, ui);
        }
      },
      async finish(d, ui) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        this.phase = 'done';
        d.stream.visible = false;
        await wait(500);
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
          await d.k.tween(500, (e) => { cap.rotation.y -= 0.25; });
          await this.capOff(d, ui);
        }
        while (this.phase === 'opening') await wait(100);
        this.held = true;
      },
      end(d) { this.held = false; this.tipped = 0; this.two = false; d.stream.visible = false; }
    },
    {
      title: 'Top with berries',
      hint: 'Tap the pancakes to add berries',
      hintTilt: 'Shake the phone, or tap, to add berries',
      async start(d) {
        this.free = [0, 1, 2, 3, 4, 5];
        this.n = 0;
        d.bowlB = PM.berryBowl();
        d.bowlB.position.copy(BERRIES);
        d.bowlB.scale.setScalar(0.001);
        d.k.stage.add(d.bowlB);
        await pop(d.k, d.bowlB, 1.1, 450);
      },
      async add(d, w, ui) {
        const { k } = d;
        this.free.splice(this.free.indexOf(w), 1);
        const berry = w % 2 ? PM.blueberry() : PM.strawberry();
        placeBerry(d, w, berry);
        const local = berry.position.clone();
        d.stack.add(berry);
        const to = d.serve.localToWorld(local.clone());
        k.stage.attach(berry);
        berry.position.copy(BERRIES).add(V(0, 0.45, 0));
        await k.fly(berry, to, 480, 0.9);
        d.stack.attach(berry);
        berry.position.copy(local);
        d.berries.push(berry);
        this.n++;
        ui.progress(this.n / 6);
        if (this.n === 6 && !d.topped) {
          d.topped = true;
          await wait(250);
          await k.fly(d.bowlB, V(-5, 0, -2), 500, 0.3);
          d.bowlB.visible = false;
          ui.next();
        }
      },
      down(d, e, ui) {
        if (!this.free.length) return;
        const p = d.k.point(e, 0.7);
        const local = d.serve.worldToLocal(p.clone());
        let best = this.free[0], bd = Infinity;
        for (const w of this.free) {
          const phi = (w + 0.5) * S;
          const dist = Math.hypot(local.x - Math.sin(phi) * 0.36, local.z - Math.cos(phi) * 0.36);
          if (dist < bd) { bd = dist; best = w; }
        }
        this.add(d, best, ui);
      },
      // Shake the phone: the bowl jiggles and a berry hops onto a free spot.
      shake(d, strength, ui) {
        if (!this.free.length || !d.bowlB) return;
        const b = d.bowlB, r0 = b.rotation.z;
        d.k.tween(240, (e) => { b.rotation.z = r0 + Math.sin(e * Math.PI * 3) * 0.12 * strength; }).then(() => { b.rotation.z = r0; });
        this.add(d, this.free[Math.floor(Math.random() * this.free.length)], ui);
      },
      async skip(d, ui) {
        for (const w of [...this.free]) { this.add(d, w, ui); await wait(150); }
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
      if (Math.random() < dt * 2.5) d.k.puff(d.serve.localToWorld(V(0, TOPY + 0.1, 0)), 0.9, 0.7);
    };
    d.k.tickers.add(d.ticker);
  },

  // Everything cooked and on the table at once, for someone opening a gift.
  setupServed(k) {
    const d = { k, pks: [], berries: [] };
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
    for (let i = 0; i < 12; i++) k.puff(d.serve.localToWorld(V(0, TOPY, 0)), 1.6, 1.1);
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
      const above = d.serve.localToWorld(ed.clone().multiplyScalar(R * 0.55).setY(TOPY + 0.45));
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
    const center = d.serve.localToWorld(dir.clone().multiplyScalar(0.5).setY(TOPY * 0.6));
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
