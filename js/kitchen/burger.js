// Burgers: press the patties, grill and flip them, melt the cheese, toast the buns, stack it all up
// in order and push a pick through the top. Each burger is eaten in three bites.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as BM from './burger-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const easeIn = (t) => t * t * t;

const BOARD_Z = 1.3;
const TOP = 0.12;                       // the board's top surface
const SPOTS = [V(-0.85, 0, BOARD_Z), V(0.85, 0, BOARD_Z)];
const PAN = V(0.35, 0, -0.7);
const PAN_Y = 0.06;
const PLATE = V(-1.72, 0, -0.6);
const PLATE_Y = 0.07;
const LETTUCE = V(-0.68, 0, -1.6);
const TOMATO = V(-0.02, 0, -0.6);
const SAUCE = V(0.72, 0, -1.6);
const TOPS = [V(1.45, 0, -0.33), V(1.74, 0, -1.3)];
const FRIES = V(-1.3, 0, -0.55);
const BOTTLE_REST = V(1.9, 0, -1.05);
const PICK_LOW = 0.34;
// Where each layer sits above the stack so far, and how much height it adds.
const LAYER = { lettuce: [0.055, 0.07], tomato: [0.04, 0.08], patty: [0.1, 0.22], sauce: [0.02, 0.04], top: [0, 0.44] };
const ORDER = ['lettuce', 'tomato', 'patty', 'sauce', 'top'];
const LABEL = { lettuce: 'lettuce', tomato: 'tomato', patty: 'patties', sauce: 'sauce', top: 'top buns' };

// Bite marks: three overlapping circles each, cut in from the side facing you.
const biteSet = (ang, dist, r) => [-0.48, 0, 0.48].map((o) => ({ x: Math.cos(ang + o) * dist, z: Math.sin(ang + o) * dist, r }));
const BITES = [biteSet(Math.PI / 2 - 0.25, 0.64, 0.27), biteSet(Math.PI / 2 + 0.75, 0.56, 0.3)];

const inv = new THREE.Matrix4(), to = new THREE.Matrix4(), back = new THREE.Matrix4(), pv = new THREE.Vector3();
const inBite = (p, circles) => circles.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.r);
function carve(b) {
  const circles = b.userData.circles;
  b.updateMatrixWorld(true);
  inv.copy(b.matrixWorld).invert();
  b.traverse((o) => {
    if (!o.isMesh || o.userData.noCarve) return;
    if (o.userData.seed) {
      o.getWorldPosition(pv).applyMatrix4(inv);
      if (inBite(pv, circles)) o.visible = false;
      return;
    }
    const pos = o.geometry.attributes.position;
    if (!o.userData.base0) o.userData.base0 = pos.array.slice();
    const base = o.userData.base0;
    to.multiplyMatrices(inv, o.matrixWorld);
    back.copy(to).invert();
    for (let i = 0; i < pos.count; i++) {
      pv.set(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]).applyMatrix4(to);
      // Pull a bitten point straight in toward the middle until it is clear of every bite.
      for (let it = 0; it < 4; it++) {
        for (const c of circles) {
          if (Math.hypot(pv.x - c.x, pv.z - c.z) >= c.r) continue;
          const pp = pv.x * pv.x + pv.z * pv.z, pc = pv.x * c.x + pv.z * c.z, cc = c.x * c.x + c.z * c.z - c.r * c.r;
          const disc = pc * pc - pp * cc;
          const s = disc > 0 && pp > 1e-9 ? Math.max(0, (pc - Math.sqrt(disc)) / pp) : 0;
          pv.x *= s;
          pv.z *= s;
        }
      }
      pv.applyMatrix4(back);
      pos.setXYZ(i, pv.x, pv.y, pv.z);
    }
    pos.needsUpdate = true;
    o.geometry.computeVertexNormals();
  });
}

function makePick(i) {
  const p = BM.pick(i ? M.C.gold : M.C.red);
  p.traverse((o) => { o.userData.noCarve = true; });
  p.rotation.y = i ? -0.5 : 0.4;
  return p;
}

function newBurger(d, i) {
  const b = new THREE.Group();
  b.position.set(SPOTS[i].x, 0, SPOTS[i].z);
  b.userData = { bites: 3, circles: [], i };
  d.k.stage.add(b);
  d.burgers[i] = b;
  d.stackY[i] = TOP;
  return b;
}

// Builds one whole burger at once, for the served table.
function fullBurger(d, i) {
  const b = newBurger(d, i);
  const add = (obj, kind) => {
    const [off, th] = kind ? LAYER[kind] : [0, 0.2];
    obj.position.set(0, d.stackY[i] + off, 0);
    d.stackY[i] += th;
    b.add(obj);
  };
  const bottom = BM.bunBottom(); BM.toast(bottom, 1); add(bottom);
  const leaf = BM.lettuce(i * 2); leaf.rotation.y = i; add(leaf, 'lettuce');
  const tom = BM.tomato(); add(tom, 'tomato');
  const p = BM.patty(); BM.setFlat(p, 1); BM.setCook(p, 1, 1);
  const ch = BM.cheese(); ch.position.y = 0.112; ch.rotation.y = 0.3 + i * 0.5; BM.melt(ch, 1); p.add(ch);
  add(p, 'patty');
  const sq = BM.squiggle(); sq.rotation.y = i * 0.6; add(sq, 'sauce');
  const top = BM.bunTop(); BM.toast(top, 1); add(top, 'top');
  const pk = makePick(i); pk.position.y = PICK_LOW; b.add(pk);
  return b;
}

export const burger = {
  id: 'burger',
  name: 'Burgers',
  blurb: 'Grill, flip, melt the cheese and stack them high',
  color: '#A44A1F',
  piece: 'bite',
  ready: 'Burgers are ready',
  wrapHint: 'Into a takeaway box, tied with string',
  openHint: 'Tap the box to open it',

  setup(k) {
    const d = { k, balls: [], burgers: [], stackY: [TOP, TOP], buns: [] };
    d.board = BM.board();
    d.board.position.set(0, 0, BOARD_Z);
    d.pan = BM.pan();
    d.pan.position.copy(PAN);
    k.stage.add(d.board, d.pan);
    for (const s of SPOTS) {
      const p = BM.patty();
      p.position.set(s.x, TOP + 0.36, s.z);
      p.rotation.y = Math.random() * 3;
      k.stage.add(p);
      d.balls.push(p);
    }
    d.press = BM.press();
    d.press.position.set(SPOTS[0].x, TOP + 1.05, SPOTS[0].z);
    k.stage.add(d.press);
    return d;
  },

  steps: [
    {
      title: 'Shape the patties',
      hint: 'Pinch, or press and hold, to flatten',
      start(d, ui) {
        this.held = false;
        this.pinchT = 0;
        this.auto = false;
        this.cur = 0;
        this.moving = false;
        this.finished = false;
        d.k.tickers.add(this.tick = (dt) => this.update(d, ui, dt));
      },
      update(d, ui, dt) {
        const b = d.balls[this.cur];
        if (!b || this.moving) return;
        // A pinch buys a moment of pressing, so closing two fingers squashes the mince.
        if (this.pinchT > 0) this.pinchT = Math.max(0, this.pinchT - dt);
        const pressing = this.held || this.auto || this.pinchT > 0;
        const p = d.press;
        let h = BM.pattyHalf(b.userData.flat);
        const top = TOP + 2 * h;
        if (pressing && p.position.y - top < 0.05 && b.userData.flat < 1) {
          BM.setFlat(b, Math.min(1, b.userData.flat + dt / 0.9));
          h = BM.pattyHalf(b.userData.flat);
        }
        b.position.y = TOP + h;
        const target = TOP + 2 * h + (pressing ? 0 : 0.35);
        p.position.y += (target - p.position.y) * Math.min(1, dt * (pressing ? 9 : 6));
        p.position.y = Math.max(p.position.y, TOP + 2 * h);
        ui.progress((d.balls[0].userData.flat + d.balls[1].userData.flat) / 2);
        if (b.userData.flat >= 1) this.nextBall(d, ui);
      },
      async nextBall(d, ui) {
        this.moving = true;
        const b = d.balls[this.cur];
        d.k.tween(300, (e) => b.scale.set(1 + 0.08 * Math.sin(Math.PI * e), 1, 1 + 0.08 * Math.sin(Math.PI * e)));
        this.cur++;
        if (this.cur >= d.balls.length) {
          if (this.finished) return;
          this.finished = true;
          d.k.tickers.delete(this.tick);
          await d.k.fly(d.press, V(3.6, 0.3, 2.3), 520, 0.6);
          d.press.visible = false;
          ui.next();
          return;
        }
        const n = d.balls[this.cur];
        await d.k.fly(d.press, V(n.position.x, TOP + 1.05, n.position.z), 420, 0.4);
        this.moving = false;
      },
      down() { this.held = true; },
      up() { this.held = false; },
      pinch(d, r) { if (r < 1) this.pinchT = Math.min(1.2, this.pinchT + (1 - r) * 2.6); },
      twoDown() { this.held = false; },
      skip() { this.auto = true; },
      end(d) { this.held = false; d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Grill them',
      hint: 'Let them sizzle',
      async start(d, ui) {
        this.phase = 'moving';
        this.side = 0;
        this.cook = 0;
        this.season = 0;
        this.held = false;
        this.auto = false;
        this.sw = null;
        d.patties = d.balls;
        await Promise.all(d.patties.map((p, i) => d.k.fly(p, V(PAN.x + (i ? 0.56 : -0.56), PAN_Y + 0.1, PAN.z + (i ? 0.08 : -0.08)), 600, 0.9)));
        for (let i = 0; i < 8; i++) d.k.puff(V(PAN.x, 0.3, PAN.z), 1.4, 0.5);
        this.phase = 'cook';
        d.k.tickers.add(this.tick = (dt, now) => this.update(d, ui, dt, now));
      },
      progress(ui) { ui.progress(this.side ? 0.5 + this.cook * 0.25 + this.season * 0.25 : this.cook * 0.5); },
      update(d, ui, dt, now) {
        if (this.phase === 'flipping' || this.phase === 'done') return;
        d.patties.forEach((p, i) => { p.position.y = PAN_Y + 0.1 + Math.abs(Math.sin(now / 45 + i * 2)) * 0.008; });
        if (Math.random() < dt * 9) {
          const p = d.patties[Math.random() < 0.5 ? 0 : 1];
          d.k.puff(V(p.position.x, 0.28, p.position.z), 0.8, 0.42);
        }
        if (this.phase === 'ready') {
          if (this.auto) this.flip(d, ui);
          return;
        }
        this.cook = Math.min(1, this.cook + dt * (this.auto ? 3 : 1) / 2.1);
        for (const p of d.patties) BM.setCook(p, this.cook, this.side);
        if (this.side === 1 && this.phase === 'season') {
          if (this.held || this.auto) this.seasonBy(d, ui, dt / 1.4, now);
          else d.shakers.forEach((s, i) => { s.rotation.z += (0 - s.rotation.z) * Math.min(1, dt * 8); });
        }
        this.progress(ui);
        if (this.cook < 1) return;
        if (this.side === 0) {
          this.phase = 'ready';
          ui.hint('Flick up to flip them');
          if (this.auto) this.flip(d, ui);
        } else if (this.season >= 1) this.done(d, ui);
      },
      // Salt and pepper rain onto the patties, a pinch per shake.
      seasonBy(d, ui, amount, now = performance.now()) {
        if (this.phase !== 'season' || this.season >= 1) return;
        this.season = Math.min(1, this.season + amount);
        d.shakers.forEach((s, i) => { s.rotation.z = Math.PI * 0.82 + Math.sin(now / 50 + i) * 0.25; });
        const n = Math.ceil(amount * 40);
        for (let j = 0; j < n; j++) {
          const p = d.patties[Math.random() < 0.5 ? 0 : 1];
          const dark = Math.random() < 0.55;
          const sp = BM.speck(dark);
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.4;
          sp.position.set(Math.cos(a) * r, 0.75, Math.sin(a) * r);
          p.add(sp);
          d.k.tween(300 + Math.random() * 200, (e) => { sp.position.y = 0.75 - 0.645 * e; }, ease.linear);
        }
        this.progress(ui);
        if (this.season >= 1) {
          if (this.cook >= 1) this.done(d, ui);
          else ui.hint('Nearly done');
        }
      },
      async done(d, ui) {
        if (this.phase === 'done') return;
        this.phase = 'done';
        d.k.tickers.delete(this.tick);
        d.patties.forEach((p) => { p.position.y = PAN_Y + 0.1; });
        await Promise.all(d.shakers.map((s, i) => { d.k.tween(300, (e) => { s.rotation.z *= 1 - e; }); return d.k.fly(s, V(3.8, 0.3, -1.5 + i * 0.6), 500, 0.6); }));
        d.shakers.forEach((s) => { s.visible = false; });
        ui.next();
      },
      async flip(d, ui) {
        if (this.phase !== 'ready') return;
        this.phase = 'flipping';
        for (let i = 0; i < 10; i++) d.k.puff(V(PAN.x, 0.35, PAN.z), 1.5, 0.6);
        await Promise.all(d.patties.map((p) => d.k.tween(560, (e) => {
          p.rotation.x = Math.PI * e;
          p.position.y = PAN_Y + 0.1 + Math.sin(Math.PI * e) * 0.75;
        }, ease.inOut)));
        for (const p of d.patties) { p.rotation.x = 0; BM.setCook(p, 0, 1); }
        this.side = 1;
        this.cook = 0;
        // The shakers come in, held over the pan.
        d.shakers = [BM.shaker(0xFBF8F2), BM.shaker(0x3B2A22)];
        d.shakers.forEach((s, i) => {
          s.position.set(PAN.x + (i ? 0.5 : -0.5), 1.25, PAN.z - 0.1);
          s.scale.setScalar(0.001);
          d.k.stage.add(s);
          pop(d.k, s);
        });
        this.phase = 'season';
        ui.hint(ui.tilting ? 'Shake the phone to season' : 'Press and hold to season');
      },
      flick(d, v, ui) { if (this.phase === 'ready') this.flip(d, ui); },
      shake(d, strength, ui) { this.seasonBy(d, ui, 0.12 + 0.08 * strength); },
      down(d, e) {
        this.sw = { x: e.clientX, y: e.clientY };
        if (this.phase === 'season') this.held = true;
      },
      move(d, e, ui) {
        if (!this.sw) return;
        if (Math.hypot(e.clientX - this.sw.x, e.clientY - this.sw.y) < 36) return;
        this.sw = null;
        // A slower swipe flips too.
        if (this.phase === 'ready') this.flip(d, ui);
        else if (this.phase === 'cook' && this.side === 0) ui.hint('Let them brown first');
      },
      up() { this.sw = null; this.held = false; },
      skip(d, ui) {
        this.auto = true;
        if (this.phase === 'ready') this.flip(d, ui);
      },
      end(d) { this.held = false; d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Add the cheese',
      hint: 'Drag a slice onto each patty',
      async start(d) {
        d.slices = SPOTS.map((s, i) => {
          const c = BM.cheese();
          c.position.set(s.x, TOP + 0.013, s.z);
          c.rotation.y = (i ? -0.25 : 0.2);
          c.userData.home = c.position.clone();
          c.scale.setScalar(0.001);
          d.k.stage.add(c);
          return c;
        });
        this.placed = 0;
        this.drag = null;
        for (const c of d.slices) { pop(d.k, c); await wait(90); }
      },
      target(d, c) {
        const free = d.patties.filter((p) => !p.userData.cheesed);
        return free[d.slices.indexOf(c)] && free.length === 2 ? free[d.slices.indexOf(c)] : free[0];
      },
      async place(d, c, p, ui) {
        c.userData.placed = true;
        p.userData.cheesed = true;
        const r0 = c.rotation.y;
        d.k.tween(450, (e) => { c.rotation.y = r0 + 0.4 * e; });
        await d.k.fly(c, V(p.position.x, PAN_Y + 0.2 + 0.012, p.position.z), 450, 0.7);
        p.attach(c);
        for (let i = 0; i < 4; i++) d.k.puff(V(p.position.x, 0.4, p.position.z), 0.6, 0.45);
        this.placed++;
        ui.progress(this.placed / 2);
        await d.k.tween(900, (e) => BM.melt(c, e), ease.out);
        if (this.placed === 2 && !this.finished) { this.finished = true; ui.next(); }
      },
      down(d, e) {
        const free = d.slices.filter((c) => !c.userData.placed);
        let c = d.k.pick(e, free);
        if (!c) {
          const p = d.k.point(e, TOP);
          let bd = 1.3;
          for (const x of free) { const dist = flat(p, x.position); if (dist < bd) { bd = dist; c = x; } }
          // A tap on a patty uses the next slice.
          if (!c && free.length) {
            const pt = d.patties.find((x) => !x.userData.cheesed && flat(d.k.point(e, 0.26), x.position) < 0.9);
            if (pt) { this.place(d, free[0], pt, this.ui); return; }
          }
        }
        this.drag = c ? { c, x: e.clientX, y: e.clientY, moved: false } : null;
      },
      move(d, e) {
        const g = this.drag;
        if (!g) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
        if (!g.moved) return;
        const p = d.k.point(e, 0.55);
        g.c.position.set(p.x, 0.55, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g || g.c.userData.placed) return;
        if (!g.moved) return this.place(d, g.c, this.target(d, g.c), ui);
        let best = null, bd = 1.2;
        for (const p of d.patties.filter((x) => !x.userData.cheesed)) { const dist = flat(p.position, g.c.position); if (dist < bd) { bd = dist; best = p; } }
        if (best) this.place(d, g.c, best, ui);
        else d.k.fly(g.c, g.c.userData.home, 380, 0.3);
      },
      async skip(d, ui) {
        this.drag = null;
        for (const c of d.slices.filter((x) => !x.userData.placed)) { this.place(d, c, this.target(d, c), ui); await wait(160); }
      }
    },
    {
      title: 'Toast the buns',
      hint: 'Tap each bun to toast it',
      async start(d) {
        const { k } = d;
        this.done = 0;
        this.finished = false;
        d.plate = M.plate(0.66);
        d.plate.position.copy(PLATE);
        d.plate.scale.setScalar(0.001);
        k.stage.add(d.plate);
        await pop(k, d.plate);
        d.patties.forEach((p, i) => k.fly(p, V(PLATE.x + i * 0.04, PLATE_Y + 0.1 + i * 0.23, PLATE.z - i * 0.03), 560 + i * 120, 0.9));
        for (let i = 0; i < 2; i++) {
          newBurger(d, i);
          const bottom = BM.bunBottom(), top = BM.bunTop();
          bottom.position.set(SPOTS[i].x, TOP, SPOTS[i].z);
          top.position.set(SPOTS[i].x, TOP + 0.2, SPOTS[i].z);
          for (const h of [bottom, top]) { h.scale.setScalar(0.001); k.stage.add(h); pop(k, h); }
          d.buns[i] = { bottom, top };
          await wait(120);
        }
      },
      async toastBun(d, i, ui) {
        const { k } = d;
        const bun = d.buns[i];
        bun.started = true;
        const sb = V(PAN.x - 0.5 + i, 0, PAN.z + 0.48), st = V(PAN.x - 0.5 + i, 0, PAN.z - 0.48);
        k.tween(520, (e) => { bun.bottom.rotation.x = Math.PI * e; });
        await Promise.all([
          k.fly(bun.bottom, V(sb.x, PAN_Y + 0.2, sb.z), 520, 0.9),
          k.fly(bun.top, V(st.x, PAN_Y, st.z), 560, 1.1)
        ]);
        let last = 0;
        await k.tween(1100, (e) => {
          BM.toast(bun.bottom, e);
          BM.toast(bun.top, e);
          if (e - last > 0.12) { last = e; k.puff(V(sb.x, 0.3, (sb.z + st.z) / 2), 1.0, 0.45); }
        }, ease.linear);
        k.tween(520, (e) => { bun.bottom.rotation.x = Math.PI * (1 - e); });
        await k.fly(bun.bottom, V(SPOTS[i].x, TOP, SPOTS[i].z), 520, 0.9);
        d.burgers[i].attach(bun.bottom);
        d.stackY[i] = TOP + 0.2;
        this.done++;
        ui.progress(this.done / 2);
        if (this.done === 2 && !this.finished) { this.finished = true; ui.next(); }
      },
      down(d, e, ui) {
        const free = [0, 1].filter((i) => d.buns[i] && !d.buns[i].started);
        if (!free.length) return;
        const p = d.k.point(e, 0.3);
        let best = free[0], bd = Infinity;
        for (const i of free) { const dist = flat(p, SPOTS[i]); if (dist < bd) { bd = dist; best = i; } }
        this.toastBun(d, best, ui);
      },
      async skip(d, ui) {
        while (d.buns.length < 2) await wait(60);
        for (const i of [0, 1]) if (!d.buns[i].started) { this.toastBun(d, i, ui); await wait(250); }
      }
    },
    {
      title: 'Build the stack',
      hint: 'Tap the lettuce',
      async start(d) {
        const { k } = d;
        this.n = 0;
        this.busy = false;
        this.finished = false;
        this.held = false;
        this.auto = false;
        this.tiltMag = 0;
        d.tops = d.buns.map((b) => b.top);
        d.tops.forEach((t, i) => k.fly(t, TOPS[i], 560 + i * 100, 0.9));
        wait(250).then(() => k.fly(d.pan, V(5.2, 0, -1.4), 650, 0.2)).then(() => { d.pan.visible = false; });
        d.leaves = [0, 1].map((i) => {
          const l = BM.lettuce(i * 2);
          l.position.set(LETTUCE.x + i * 0.05, 0.05 + i * 0.06, LETTUCE.z);
          l.rotation.y = i * 1.3;
          return l;
        });
        d.tomatoes = [0, 1].map((i) => {
          const t = BM.tomato();
          t.position.set(TOMATO.x + (i ? 0.22 : -0.22), 0.045 + i * 0.06, TOMATO.z + (i ? 0.05 : -0.05));
          t.rotation.z = i ? -0.12 : 0;
          return t;
        });
        d.bottle = BM.sauceBottle();
        d.bottle.position.copy(SAUCE);
        for (const o of [...d.leaves, ...d.tomatoes, d.bottle]) { o.scale.setScalar(0.001); k.stage.add(o); pop(k, o); await wait(60); }
        k.tickers.add(this.tick = (dt, now) => {
          if (this.n >= ORDER.length) return;
          const s = 1 + 0.07 * Math.pow(Math.sin(now / 170), 2);
          for (const o of this.items(d, ORDER[this.n])) if (!o.userData.taken) o.scale.setScalar(s);
        });
      },
      items(d, key) {
        return { lettuce: d.leaves, tomato: d.tomatoes, patty: d.patties, sauce: [d.bottle], top: d.tops }[key];
      },
      centre(d, key) {
        const list = this.items(d, key);
        const c = V(0, 0, 0);
        for (const o of list) c.add(o.position);
        return c.multiplyScalar(1 / list.length);
      },
      async add(d, key, ui) {
        const { k } = d;
        this.busy = true;
        const list = this.items(d, key);
        list.forEach((o) => { o.userData.taken = true; o.scale.setScalar(1); });
        if (key === 'sauce') {
          const bt = d.bottle;
          for (const i of [0, 1]) {
            const b = d.burgers[i], y = d.stackY[i];
            const sq = BM.squiggle();
            sq.position.set(0, y + LAYER.sauce[0], 0);
            sq.userData.grow(0);
            b.add(sq);
            const r0 = bt.rotation.z;
            k.tween(420, (e) => { bt.rotation.z = r0 + (Math.PI - r0) * e; });
            await k.fly(bt, V(b.position.x - 0.34, y + 1.25, b.position.z), 420, 0.5);
            bt.rotation.z = Math.PI;
            // Tilting the phone (or pressing and holding) squeezes the sauce out along a zigzag.
            ui.hint(ui.tilting ? 'Tilt the phone to squeeze' : 'Press and hold to squeeze');
            this.squeezing = true;
            await new Promise((done) => {
              let e = 0;
              const tick = (dt) => {
                const rate = this.auto ? 1.4 : this.held ? 1.1 : Math.max(0, this.tiltMag - 0.15) * 2.4;
                if (rate <= 0) return;
                e = Math.min(1, e + (dt * rate) / 0.9);
                sq.userData.grow(e);
                bt.position.x = b.position.x - 0.34 + 0.68 * e;
                bt.position.z = b.position.z + 0.24 * Math.sin(e * Math.PI * 5) * 0.8;
                bt.scale.set(1 - 0.08 * Math.abs(Math.sin(e * 30)), 1, 1);
                ui.progress((this.n + (i + e) / 2) / ORDER.length);
                if (e >= 1) { k.tickers.delete(tick); done(); }
              };
              k.tickers.add(tick);
            });
            this.squeezing = false;
            bt.scale.setScalar(1);
            d.stackY[i] += LAYER.sauce[1];
          }
          k.tween(420, (e) => { bt.rotation.z = Math.PI * (1 - e); });
          await k.fly(bt, SAUCE, 420, 0.5);
          bt.rotation.z = 0;
        } else {
          const [off, th] = LAYER[key];
          await Promise.all(list.map(async (o, i) => {
            await wait(i * 120);
            const b = d.burgers[i];
            await k.fly(o, V(b.position.x, d.stackY[i] + off, b.position.z), 540, 0.9);
            o.rotation.z = 0;
            b.attach(o);
            d.stackY[i] += th;
            k.tween(220, (e) => b.scale.set(1 + 0.04 * Math.sin(Math.PI * e), 1 - 0.04 * Math.sin(Math.PI * e), 1 + 0.04 * Math.sin(Math.PI * e)));
          }));
        }
        this.n++;
        ui.progress(this.n / ORDER.length);
        this.busy = false;
        if (this.n < ORDER.length) ui.hint(`Tap the ${LABEL[ORDER[this.n]]}`);
        else if (!this.finished) { this.finished = true; ui.next(); }
      },
      tilt(d, t) { this.tiltMag = Math.hypot(t.x, t.y); },
      up() { this.held = false; },
      down(d, e, ui) {
        if (this.squeezing) { this.held = true; return; }
        if (this.busy || this.n >= ORDER.length) return;
        const p = d.k.point(e, 0.2);
        let best = null, bd = 1.25;
        for (const key of ORDER.slice(this.n)) { const dist = flat(p, this.centre(d, key)); if (dist < bd) { bd = dist; best = key; } }
        if (!best) return;
        if (best === ORDER[this.n]) return this.add(d, best, ui);
        ui.hint(`Not yet. Tap the ${LABEL[ORDER[this.n]]}`);
        for (const o of this.items(d, best)) {
          const r0 = o.rotation.y;
          d.k.tween(360, (t) => { o.rotation.y = r0 + 0.25 * Math.sin(t * Math.PI * 3) * (1 - t); });
        }
      },
      async skip(d, ui) {
        this.auto = true;
        while (this.n < ORDER.length) {
          if (this.busy) { await wait(60); continue; }
          await this.add(d, ORDER[this.n], ui);
        }
      },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Pick on top',
      hint: 'Drag down to push the picks in',
      async start(d) {
        const { k } = d;
        this.t = 0;
        this.drag = null;
        this.finished = false;
        this.ready = false;
        k.fly(d.plate, V(-5, 0, -1.2), 600, 0.2).then(() => { d.plate.visible = false; });
        k.fly(d.bottle, BOTTLE_REST, 600, 0.6);
        this.high = Math.max(...d.stackY) + 0.3;
        d.picks = [0, 1].map((i) => {
          const p = makePick(i);
          p.position.set(SPOTS[i].x, this.high, SPOTS[i].z);
          p.scale.setScalar(0.001);
          k.stage.add(p);
          return p;
        });
        await Promise.all(d.picks.map((p) => pop(k, p, 1, 420)));
        this.ready = true;
      },
      set(d, t) {
        this.t = t;
        d.picks.forEach((p) => { p.position.y = this.high + (PICK_LOW - this.high) * t; });
        const sq = 1 - 0.06 * Math.max(0, t - 0.15);
        d.burgers.forEach((b) => b.scale.set(1, sq, 1));
        this.ui.progress(t);
      },
      async finish(d, ui) {
        if (this.finished) return;
        this.finished = true;
        const t0 = this.t;
        await d.k.tween(300, (e) => this.set(d, t0 + (1 - t0) * e));
        d.picks.forEach((p, i) => d.burgers[i].attach(p));
        await d.k.tween(380, (e) => d.burgers.forEach((b) => b.scale.set(1, 0.94 + 0.06 * e, 1)), ease.back);
        ui.next();
      },
      down(d, e) { if (this.ready && !this.finished) this.drag = { y: e.clientY, t0: this.t }; },
      move(d, e) {
        if (!this.drag) return;
        this.set(d, Math.max(0, Math.min(1, this.drag.t0 + (e.clientY - this.drag.y) / 110)));
      },
      up(d, e, ui) {
        if (!this.drag) return;
        this.drag = null;
        if (this.t > 0.45) return this.finish(d, ui);
        const t0 = this.t;
        d.k.tween(300, (k) => this.set(d, t0 * (1 - k)), ease.back);
      },
      async skip(d, ui) {
        this.drag = null;
        while (!this.ready) await wait(60);
        this.finish(d, ui);
      }
    }
  ],

  // Fries on the side.
  async serve(d) {
    d.fries = BM.fries();
    d.fries.position.copy(FRIES);
    d.fries.scale.setScalar(0.001);
    d.k.stage.add(d.fries);
    await pop(d.k, d.fries, 1, 450);
    d.ticker = (dt) => {
      if (Math.random() < dt * 1.2) {
        const b = d.burgers[Math.random() < 0.5 ? 0 : 1];
        if (b && b.visible) d.k.puff(V(b.position.x, 1.1, b.position.z), 0.6, 0.5);
      }
    };
    d.k.tickers.add(d.ticker);
  },

  // Both burgers built, with fries and sauce, for a gift or the menu table.
  setupServed(k) {
    const d = { k, burgers: [], stackY: [TOP, TOP] };
    d.board = BM.board();
    d.board.position.set(0, 0, BOARD_Z);
    k.stage.add(d.board);
    fullBurger(d, 0);
    fullBurger(d, 1);
    d.fries = BM.fries();
    d.fries.position.copy(FRIES);
    d.bottle = BM.sauceBottle();
    d.bottle.position.copy(BOTTLE_REST);
    k.stage.add(d.fries, d.bottle);
    return d;
  },

  // A kraft takeaway box comes down over the burgers and gets tied with red string.
  async wrap(d, instant = false) {
    const { k } = d;
    if (d.ticker) k.tickers.delete(d.ticker);
    if (!d.box) {
      d.box = BM.takeaway(3.3, 1.5, 2.0);
      d.box.add(d.box.userData.string);
      k.stage.add(d.box);
    }
    const s = d.box.userData.string;
    d.box.visible = true;
    s.visible = true;
    const at = V(0, TOP - 0.01, BOARD_Z);
    if (instant) {
      d.box.position.copy(at);
      s.scale.setScalar(1);
      return;
    }
    s.scale.setScalar(0.001);
    d.box.position.set(0, 4.5, BOARD_Z);
    await k.fly(d.box, at, 650, 0, ease.out);
    await k.tween(220, (e) => d.box.scale.set(1 + 0.03 * Math.sin(Math.PI * e), 1 - 0.04 * Math.sin(Math.PI * e), 1 + 0.03 * Math.sin(Math.PI * e)));
    await k.tween(500, (e) => s.scale.set(Math.max(0.001, e), 1, Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    const { k } = d;
    const s = d.box.userData.string;
    await k.tween(400, (e) => s.scale.set(Math.max(0.001, 1 - e), 1, Math.max(0.001, 1 - e)));
    s.visible = false;
    for (let i = 0; i < 8; i++) k.puff(V((Math.random() - 0.5) * 2, 1.2, BOARD_Z), 1.2, 0.9);
    await k.fly(d.box, V(4.2, 3.2, -1.6), 750, 1.2);
    d.box.visible = false;
    d.ticker = (dt) => {
      if (Math.random() < dt * 1.2) {
        const b = d.burgers[Math.random() < 0.5 ? 0 : 1];
        if (b && b.visible) k.puff(V(b.position.x, 1.1, b.position.z), 0.6, 0.5);
      }
    };
    k.tickers.add(d.ticker);
  },

  // One entry per bite left, so the count reads "Tap a bite · 6 left".
  eatables(d) {
    return d.burgers.filter((b) => b.visible).flatMap((b) => Array(b.userData.bites).fill(b));
  },

  async bite(d, b) {
    const { k } = d;
    const u = b.userData;
    if (u.bites <= 0) return;
    u.bites--;
    const home = V(SPOTS[u.i].x, 0, SPOTS[u.i].z);
    const near = V(b.position.x * 0.4, 1.3, 2.2);
    k.tween(380, (e) => { b.rotation.x = 0.6 * e; });
    await k.fly(b, near, 380, 0.3);
    if (u.bites > 0) {
      u.circles.push(...BITES[2 - u.bites]);
      carve(b);
      const s0 = b.scale.x;
      await k.tween(220, (e) => { const q = Math.sin(Math.PI * e); b.scale.set(s0 * (1 - 0.06 * q), 1 - 0.1 * q, s0 * (1 - 0.06 * q)); });
      b.scale.set(s0 * 0.97, 1, s0 * 0.97);
      for (let i = 0; i < 3; i++) k.puff(V(b.position.x, b.position.y + 0.6, b.position.z + 0.5), 0.4, 0.3);
      await wait(120);
      k.tween(380, (e) => { b.rotation.x = 0.6 * (1 - e); });
      await k.fly(b, home, 380, 0.3);
      b.rotation.x = 0;
    } else {
      const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
      const s0 = b.scale.x;
      k.tween(420, (e) => b.scale.setScalar(s0 * (1 - 0.5 * e)));
      await k.fly(b, mouth, 420, 0.3, easeIn);
      b.visible = false;
    }
  }
};
