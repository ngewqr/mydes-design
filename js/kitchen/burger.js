// Burgers: scoop and press the patties, grill and flip them, melt the cheese, toast the buns, stack
// it all up and push a pick through the top. Each burger is eaten in three bites.
// The cook decides how much mince, cheese, salt and filling go in, and how long things stay on the
// heat: thin patties burn fast, big ones stay pink, buns burn, and a stack piled too high topples.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as BM from './burger-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
// False once the dish has been thrown away and started again.
const alive = (d) => !!d.board.parent;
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
const LAYER = { lettuce: [0.055, 0.07], tomato: [0.04, 0.08], patty: [0.1, 0.22], sauce: [0.02, 0.04], onion: [0.01, 0.04], pickles: [0.005, 0.035], top: [0, 0.44] };
const MINCE_OK = 0.6;                   // mince for a proper patty; the meter runs to 1.25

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
      hint: 'Pick a mince, tap again for more. Then press and hold, or pinch, to flatten',
      start(d, ui) {
        this.held = false;
        this.pinchT = 0;
        this.auto = false;
        this.cur = 0;
        this.moving = false;
        this.finished = false;
        this.bump = 0;
        this.warned = false;
        d.mince = 0;
        d.size = 1;
        for (const b of d.balls) b.scale.setScalar(0.001);
        this.amt = ui.amount({ label: 'Mince', ideal: [0.45, 0.8] });
        ui.choices(Object.entries(BM.MINCE).map(([id, m]) => ({
          id: `bg-${id}`, name: m.name, swatch: hex(m.raw),
          make: () => { const p = BM.patty(); BM.setMince(p, id); return p; }
        })), (id) => this.scoop(d, id.slice(3), ui));
        d.k.tickers.add(this.tick = (dt) => this.update(d, ui, dt));
      },
      size(d) { return Math.max(0.5, Math.cbrt(d.mince / MINCE_OK)); },
      // Every tap drops another scoop of mince on both patties.
      scoop(d, kind, ui) {
        if (this.finished) return;
        d.kind = kind;
        d.mince += 0.15;
        this.bump = 1;
        this.amt.set(d.mince);
        for (const b of d.balls) { BM.setMince(b, kind); d.k.puff(V(b.position.x, TOP + 0.4, b.position.z), 0.4, 0.35); }
        if (this.amt.verdict() === 'much' && !this.warned) { this.warned = true; ui.hint('That is a big patty…'); }
        else if (d.mince < 0.2) ui.hint('Tap again for more, then press and hold to flatten');
      },
      update(d, ui, dt) {
        const s = this.size(d);
        this.bump = Math.max(0, this.bump - dt * 4);
        if (d.mince > 0) for (const x of d.balls) x.scale.setScalar(s * (1 + 0.12 * Math.sin(Math.PI * this.bump)));
        const b = d.balls[this.cur];
        if (!b || this.moving) return;
        // A pinch buys a moment of pressing, so closing two fingers squashes the mince.
        if (this.pinchT > 0) this.pinchT = Math.max(0, this.pinchT - dt);
        const pressing = this.held || this.auto || this.pinchT > 0;
        if (pressing && d.mince <= 0) { ui.hint('Pick a mince first'); return; }
        const p = d.press;
        let h = BM.pattyHalf(b.userData.flat) * s;
        const top = TOP + 2 * h;
        if (pressing && p.position.y - top < 0.05 && b.userData.flat < 1) {
          BM.setFlat(b, Math.min(1, b.userData.flat + dt / 0.9));
          h = BM.pattyHalf(b.userData.flat) * s;
        }
        for (const x of d.balls) x.position.y = TOP + BM.pattyHalf(x.userData.flat) * s;
        const target = TOP + 2 * h + (pressing ? 0 : 0.35);
        p.position.y += (target - p.position.y) * Math.min(1, dt * (pressing ? 9 : 6));
        p.position.y = Math.max(p.position.y, TOP + 2 * h);
        ui.progress((d.balls[0].userData.flat + d.balls[1].userData.flat) / 2);
        if (b.userData.flat >= 1) this.nextBall(d, ui);
      },
      async nextBall(d, ui) {
        this.moving = true;
        this.cur++;
        if (this.cur >= d.balls.length) {
          if (this.finished) return;
          this.finished = true;
          d.k.tickers.delete(this.tick);
          this.done(d, ui);
          await d.k.fly(d.press, V(3.6, 0.3, 2.3), 520, 0.6);
          d.press.visible = false;
          ui.next();
          return;
        }
        const n = d.balls[this.cur];
        await d.k.fly(d.press, V(n.position.x, TOP + 1.05, n.position.z), 420, 0.4);
        this.moving = false;
      },
      // How big they came out decides how they grill.
      done(d, ui) {
        d.size = this.size(d);
        for (const x of d.balls) x.scale.setScalar(d.size);
        const how = this.amt.verdict();
        d.thin = how === 'little';
        d.big = how === 'much';
        if (d.mince > 1.05) { d.huge = true; ui.flaw('Patties too big for the bun'); }
        ui.choicesDone();
        this.amt.done();
      },
      down() { this.held = true; },
      up() { this.held = false; },
      pinch(d, r) { if (r < 1) this.pinchT = Math.min(1.2, this.pinchT + (1 - r) * 2.6); },
      twoDown() { this.held = false; },
      skip(d, ui) {
        if (this.finished) return;
        if (this.amt.verdict() !== 'right') {
          d.mince = MINCE_OK - 0.15;
          this.scoop(d, d.kind || 'beef', ui);
        }
        this.auto = true;
      },
      end(d) { this.held = false; d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Grill them',
      hint: 'They cook as you watch. Flip them when they are brown underneath',
      async start(d, ui) {
        this.phase = 'moving';
        this.side = 0;
        this.salt = 0;
        this.sw = null;
        this.h = null;
        d.cheeses = [];
        d.patties = d.balls;
        await Promise.all(d.patties.map((p, i) => d.k.fly(p, V(PAN.x + (i ? 0.56 : -0.56), PAN_Y + 0.1 * d.size, PAN.z + (i ? 0.08 : -0.08)), 600, 0.9)));
        if (!alive(d)) return;
        for (let i = 0; i < 8; i++) d.k.puff(V(PAN.x, 0.3, PAN.z), 1.4, 0.5);
        this.phase = 'cook';
        d.k.tickers.add(this.tick = (dt, now) => this.update(d, ui, dt, now));
        this.grill(d, ui);
      },
      // Thin patties cook fast and burn fast; big ones take longer.
      grill(d, ui) {
        const s = d.size;
        const T = { cookS: clamp(5 * s * s, 3, 8), goodS: d.thin ? 2.2 : 3.5, overS: d.thin ? 1.6 : 2.5 };
        const side = this.side;
        const h = this.h = ui.heat({ food: 'patties', plural: true, kind: 'burn', ruin: 'burnt', ...T, objects: d.patties, action: side ? 'Take them off' : 'Flip them' });
        h.done.then((how) => (side ? this.off(d, ui, how, h) : this.flip(d, ui, how)));
      },
      update(d, ui, dt, now) {
        if (this.phase !== 'cook') return;
        d.patties.forEach((p, i) => { p.position.y = PAN_Y + 0.1 * d.size + Math.abs(Math.sin(now / 45 + i * 2)) * 0.008; });
        if (Math.random() < dt * 9) {
          const p = d.patties[Math.random() < 0.5 ? 0 : 1];
          d.k.puff(V(p.position.x, 0.28, p.position.z), 0.8, 0.42);
        }
        const h = this.h;
        if (h && h.level < 1 && h.state !== 'off') for (const p of d.patties) BM.setCook(p, h.level, this.side);
        // Cheese on the pan melts over the patty in a couple of seconds.
        for (const c of d.cheeses) {
          if (c.userData.t >= 1.6) continue;
          c.userData.t += dt;
          BM.melt(c, Math.min(1, c.userData.t / 1.6));
        }
        if (d.shakers) d.shakers.forEach((s) => { s.rotation.z += (0 - s.rotation.z) * Math.min(1, dt * 6); });
      },
      async flip(d, ui, how) {
        this.phase = 'flipping';
        d.over1 = how === 'over';
        for (let i = 0; i < 10; i++) d.k.puff(V(PAN.x, 0.35, PAN.z), 1.5, 0.6);
        await Promise.all(d.patties.map((p) => d.k.tween(560, (e) => {
          p.rotation.x = Math.PI * e;
          p.position.y = PAN_Y + 0.1 * d.size + Math.sin(Math.PI * e) * 0.75;
        }, ease.inOut)));
        for (const p of d.patties) { p.rotation.x = 0; BM.setCook(p, 0, 1); }
        this.side = 1;
        this.phase = 'cook';
        // The shakers come in, held over the pan.
        d.shakers = [BM.shaker(0xFBF8F2), BM.shaker(0x3B2A22)];
        d.shakers.forEach((s, i) => {
          s.position.set(PAN.x + (i ? 0.5 : -0.5), 1.25, PAN.z - 0.1);
          s.scale.setScalar(0.001);
          d.k.stage.add(s);
          pop(d.k, s);
        });
        this.grill(d, ui);
        this.amt = ui.amount({ label: 'Salt and pepper', ideal: [0.3, 0.7] });
        ui.choices([
          { id: 'bg-cheese', name: 'Cheese slice', swatch: hex(BM.B.cheese), make: () => BM.cheese() },
          { id: 'bg-salt', name: 'Salt and pepper', swatch: '#D9D4CC', make: () => BM.shaker(0xFBF8F2) }
        ], (id) => (id === 'bg-cheese' ? this.cheese(d) : this.season(d, 0.15)));
        ui.hint(ui.tilting ? 'Add cheese, and shake the phone to season' : 'Add cheese and seasoning while they cook');
      },
      // A slice on each patty; more taps stack more slices.
      cheese(d) {
        if (this.phase !== 'cook' || this.side !== 1) return;
        const n = d.cheeses.length / 2;
        for (const p of d.patties) {
          const c = BM.cheese();
          c.position.set((Math.random() - 0.5) * 0.04 * n, 0.112 + n * 0.028, (Math.random() - 0.5) * 0.04 * n);
          c.rotation.y = Math.random() * 1.5;
          c.userData.t = 0;
          p.add(c);
          d.cheeses.push(c);
          const y = c.position.y;
          d.k.tween(260, (e) => { c.position.y = y + (1 - e) * 0.8; }, easeIn);
        }
      },
      // Salt and pepper rain onto the patties, a pinch per tap or shake.
      season(d, amount) {
        if (this.phase !== 'cook' || this.side !== 1) return;
        this.salt += amount;
        this.amt.set(this.salt);
        d.shakers.forEach((s, i) => { s.rotation.z = Math.PI * 0.8 + i * 0.1; });
        const n = Math.ceil(amount * 40);
        for (let j = 0; j < n; j++) {
          const p = d.patties[j % 2];
          const sp = BM.speck(Math.random() < 0.55);
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.4;
          sp.position.set(Math.cos(a) * r, 0.75, Math.sin(a) * r);
          p.add(sp);
          d.k.tween(300 + Math.random() * 200, (e) => { sp.position.y = 0.75 - 0.645 * e; }, ease.linear);
        }
      },
      async off(d, ui, how, h) {
        this.phase = 'done';
        ui.choicesDone();
        const salt = this.amt.verdict();
        this.amt.done();
        if (salt === 'much') ui.flaw('Too salty');
        const per = d.cheeses.length / 2;
        if (per >= 3) {
          ui.flaw('So much cheese it slid off');
          for (const c of d.cheeses.slice(4)) c.position.x += 0.12;
        }
        if (d.cheeses.some((c) => c.userData.t < 0.8)) ui.flaw('The cheese did not melt');
        if (d.big && how === 'perfect' && h.level - 1 < h.goodEnd * 0.5) ui.flaw('Big patties: still pink in the middle');
        if (how === 'over' || d.over1) ui.flaw('Patties a bit charred');
        d.patties.forEach((p) => { p.position.y = PAN_Y + 0.1 * d.size; });
        await Promise.all(d.shakers.map((s, i) => d.k.fly(s, V(3.8, 0.3, -1.5 + i * 0.6), 500, 0.6)));
        d.shakers.forEach((s) => { s.visible = false; });
        ui.next();
      },
      flick(d, v) { if (this.phase === 'cook' && this.h) this.h.takeOff(); },
      shake(d, strength) { this.season(d, 0.08 + 0.06 * strength); },
      down(d, e) { this.sw = { x: e.clientX, y: e.clientY }; },
      move(d, e) {
        if (!this.sw) return;
        if (Math.hypot(e.clientX - this.sw.x, e.clientY - this.sw.y) < 36) return;
        this.sw = null;
        // A slower swipe flips (or takes them off) too.
        if (this.phase === 'cook' && this.h) this.h.takeOff();
      },
      up() { this.sw = null; },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Toast the buns',
      hint: 'Tap a bun to put them on the pan',
      async start(d) {
        const { k } = d;
        this.started = false;
        this.ready = false;
        d.plate = M.plate(0.66);
        d.plate.position.copy(PLATE);
        d.plate.scale.setScalar(0.001);
        k.stage.add(d.plate);
        await pop(k, d.plate);
        d.patties.forEach((p, i) => k.fly(p, V(PLATE.x + i * 0.04, PLATE_Y + 0.1 * d.size + i * 0.23 * d.size, PLATE.z - i * 0.03), 560 + i * 120, 0.9));
        for (let i = 0; i < 2; i++) {
          newBurger(d, i);
          const bottom = BM.bunBottom(), top = BM.bunTop();
          bottom.position.set(SPOTS[i].x, TOP, SPOTS[i].z);
          top.position.set(SPOTS[i].x, TOP + 0.2, SPOTS[i].z);
          for (const h of [bottom, top]) { h.scale.setScalar(0.001); k.stage.add(h); pop(k, h); }
          d.buns[i] = { bottom, top };
          await wait(120);
          if (!alive(d)) return;
        }
        this.ready = true;
      },
      // All four halves go cut side down on the pan and toast in real time.
      async toast(d, ui) {
        if (this.started || !this.ready) return;
        this.started = true;
        const { k } = d;
        const halves = d.buns.flatMap((b) => [b.bottom, b.top]);
        await Promise.all(d.buns.map((bun, i) => {
          const sb = V(PAN.x - 0.5 + i, 0, PAN.z + 0.48), st = V(PAN.x - 0.5 + i, 0, PAN.z - 0.48);
          k.tween(520, (e) => { bun.bottom.rotation.x = Math.PI * e; });
          return Promise.all([k.fly(bun.bottom, V(sb.x, PAN_Y + 0.2, sb.z), 520, 0.9), k.fly(bun.top, V(st.x, PAN_Y, st.z), 560, 1.1)]);
        }));
        if (!alive(d)) return;
        const h = this.h = ui.heat({ food: 'buns', plural: true, kind: 'burn', ruin: 'burnt', cookS: 4, goodS: 3, overS: 2, objects: halves, action: 'Take them off' });
        k.tickers.add(this.tick = (dt) => {
          if (h.level < 1 && h.state !== 'off') for (const x of halves) BM.toast(x, h.level);
          if (Math.random() < dt * 6) k.puff(V(PAN.x + (Math.random() - 0.5), 0.3, PAN.z), 1.0, 0.45);
        });
        const how = await h.done;
        k.tickers.delete(this.tick);
        if (how === 'over') ui.flaw('Buns a bit burnt');
        await Promise.all(d.buns.map(async (bun, i) => {
          k.tween(520, (e) => { bun.bottom.rotation.x = Math.PI * (1 - e); });
          k.fly(bun.top, TOPS[i], 560 + i * 100, 0.9);
          await k.fly(bun.bottom, V(SPOTS[i].x, TOP, SPOTS[i].z), 520, 0.9);
          d.burgers[i].attach(bun.bottom);
          d.stackY[i] = TOP + 0.2;
        }));
        d.tops = d.buns.map((b) => b.top);
        ui.next();
      },
      flick(d, v) { if (this.h) this.h.takeOff(); },
      down(d, e, ui) { if (!this.started) this.toast(d, ui); },
      async skip(d, ui) {
        while (!this.ready) { await wait(60); if (!alive(d)) return; }
        this.toast(d, ui);
      },
      end(d) { if (this.tick) d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Build your burger',
      hint: 'Tap what goes in, in any order. Tap Top bun to finish',
      async start(d, ui) {
        const { k } = d;
        this.finished = false;
        this.queue = Promise.resolve();
        this.warned = false;
        d.count = {};
        d.pattyIn = false;
        k.fly(d.pan, V(5.2, 0, -1.4), 650, 0.2).then(() => { d.pan.visible = false; });
        // The fillings, laid out to take from.
        d.leaves = BM.lettuce(1);
        d.leaves.position.set(LETTUCE.x, 0.05, LETTUCE.z);
        d.tomatoes = BM.tomato();
        d.tomatoes.position.set(TOMATO.x, 0.045, TOMATO.z);
        d.bottle = BM.sauceBottle();
        d.bottle.position.copy(SAUCE);
        for (const o of [d.leaves, d.tomatoes, d.bottle]) { o.scale.setScalar(0.001); k.stage.add(o); pop(k, o); }
        this.amt = ui.amount({ label: 'Height', ideal: [0.35, 1.0] });
        this.amt.set(0);
        const items = [
          ['patty', 'Patty', hex(BM.MINCE[d.kind || 'beef'].cooked), () => { const p = BM.patty(); BM.setMince(p, d.kind || 'beef'); BM.setFlat(p, 1); BM.setCook(p, 1, 1); return p; }],
          ['lettuce', 'Lettuce', hex(BM.B.lettuce), () => BM.lettuce(1)],
          ['tomato', 'Tomato', hex(BM.B.tomato), () => BM.tomato()],
          ['onion', 'Onion', '#E9DDE6', () => BM.onion()],
          ['pickles', 'Pickles', '#7A9A3A', () => BM.pickles()],
          ['sauce', 'Sauce', hex(BM.B.sauce), () => BM.sauceBottle()],
          ['top', 'Top bun', hex(BM.B.crust), () => BM.bunTop()]
        ];
        ui.choices(items.map(([id, name, swatch, make]) => ({ id: `bg-${id}`, name, swatch, make })), (id) => {
          this.queue = this.queue.then(() => this.add(d, id.slice(3), ui));
        });
        // A tall stack sways.
        k.tickers.add(this.wobble = (dt, now) => {
          const amp = Math.max(0, this.meter(d) - 0.85) * 0.07;
          d.burgers.forEach((b, i) => { if (!b.userData.fallen) b.rotation.z = Math.sin(now / 210 + i * 1.7) * amp; });
        });
        d.wobble = this.wobble;
      },
      meter(d) { return (Math.max(...d.stackY) - TOP - 0.2) / 0.5; },
      layer(d, id) {
        if (id === 'patty') {
          const half = 0.1 * d.size, cheese = d.cheeses.length / 2;
          return [half, 2 * half + (cheese ? 0.02 + cheese * 0.026 : 0)];
        }
        return LAYER[id];
      },
      async add(d, id, ui) {
        if (this.finished || !alive(d)) return;
        if (id === 'top') return this.close(d, ui);
        const { k } = d;
        let objs, from;
        if (id === 'patty') {
          if (d.pattyIn) { ui.hint('Both patties are in already'); return; }
          d.pattyIn = true;
          objs = d.patties;
        } else {
          objs = [0, 1].map((i) => (id === 'lettuce' ? BM.lettuce(i * 2 + (d.count.lettuce || 0)) : id === 'tomato' ? BM.tomato() : id === 'onion' ? BM.onion() : id === 'pickles' ? BM.pickles() : BM.squiggle()));
          from = { lettuce: LETTUCE, tomato: TOMATO, sauce: SAUCE }[id] || V(0, 0, 3.2);
        }
        d.count[id] = (d.count[id] || 0) + 1;
        const [off, th] = this.layer(d, id);
        await Promise.all(objs.map(async (o, i) => {
          const b = d.burgers[i], y = d.stackY[i];
          d.stackY[i] += th;
          if (id === 'sauce') {
            o.position.set(0, y + off, 0);
            o.rotation.y = Math.random() * 3;
            o.userData.grow(0);
            b.add(o);
            await k.tween(500, (e) => o.userData.grow(e), ease.linear);
            return;
          }
          if (from) { o.position.set(from.x, 0.1, from.z); o.rotation.y = Math.random() * 3; k.stage.add(o); }
          await wait(i * 100);
          await k.fly(o, V(b.position.x, y + off, b.position.z), 480, 0.9);
          o.rotation.x = o.rotation.z = 0;
          b.attach(o);
          k.tween(220, (e) => b.scale.set(1 + 0.04 * Math.sin(Math.PI * e), 1 - 0.04 * Math.sin(Math.PI * e), 1 + 0.04 * Math.sin(Math.PI * e)));
        }));
        if (!alive(d) || this.finished) return;
        const m = this.meter(d);
        this.amt.set(m);
        if (m > 2.1) return this.topple(d, ui);
        if (m > 1.0 && !this.warned) { this.warned = true; ui.hint('It is getting wobbly…'); }
      },
      // Piled too high, both stacks fall over.
      async topple(d, ui) {
        this.finished = true;
        ui.choicesDone();
        this.amt.done();
        const { k } = d;
        // They tip over toward the cook, and the layers slide apart as they go.
        await Promise.all(d.burgers.map((b, i) => {
          b.userData.fallen = true;
          const r0 = b.rotation.z, x0 = b.position.x, z0 = b.position.z, dir = i ? 1 : -1;
          const parts = b.children.map((c) => ({ c, x: c.position.x, z: c.position.z, dx: (Math.random() - 0.5) * 0.5 * c.position.y, dz: (Math.random() - 0.3) * 0.4 * c.position.y }));
          return k.tween(700, (e) => {
            b.rotation.z = r0 + (dir * 0.35 - r0) * e;
            b.rotation.x = 1.4 * e;
            b.position.set(x0 - dir * 0.15 * e, 0.12 * Math.sin(Math.PI * e), z0 - 0.2 * e);
            for (const p of parts) { p.c.position.x = p.x + p.dx * e; p.c.position.z = p.z + p.dz * e; }
          }, easeIn);
        }));
        for (let i = 0; i < 8; i++) k.puff(V(0, 0.3, BOARD_Z), 2, 0.6);
        ui.ruin({ title: 'The stack toppled over', hint: 'Piled too high to stand. Throw it away and start again', objects: d.burgers });
      },
      async close(d, ui) {
        this.finished = true;
        ui.choicesDone();
        const how = this.amt.verdict();
        this.amt.done();
        if (!d.pattyIn) ui.flaw('No patty: just a salad bun');
        if ((d.count.sauce || 0) >= 3) ui.flaw('Dripping with sauce');
        if (how === 'much') { d.tall = true; ui.flaw('Stacked very tall: hard to bite'); }
        else if (this.meter(d) < 0.1) ui.flaw('Nothing much in it');
        const { k } = d;
        await Promise.all(d.tops.map(async (t, i) => {
          await wait(i * 120);
          const b = d.burgers[i];
          await k.fly(t, V(b.position.x, d.stackY[i], b.position.z), 540, 0.9);
          b.attach(t);
          d.stackY[i] += LAYER.top[1];
        }));
        if (!d.tall) { k.tickers.delete(this.wobble); d.burgers.forEach((b) => { b.rotation.z = 0; }); }
        ui.next();
      },
      // Done for you: a classic stack with whatever is still missing.
      async skip(d, ui) {
        if (this.finished) return;
        await this.queue;
        for (const id of ['lettuce', 'tomato', 'patty', 'sauce']) {
          if (this.finished || !alive(d)) return;
          if (id === 'patty' ? d.pattyIn : d.count[id]) continue;
          if (this.meter(d) > 1.0) break;
          await this.add(d, id, ui);
        }
        if (!this.finished) await this.close(d, ui);
      },
      end(d) { if (!d.tall) d.k.tickers.delete(this.wobble); }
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
        // Patties left out of the burger go away with the plate.
        if (!d.pattyIn) d.patties.forEach((p) => d.plate.attach(p));
        k.fly(d.plate, V(-5, 0, -1.2), 600, 0.2).then(() => { d.plate.visible = false; });
        k.fly(d.bottle, BOTTLE_REST, 600, 0.6);
        for (const o of [d.leaves, d.tomatoes]) k.fly(o, V(o.position.x * 2, 0, -4.5), 600, 0.3).then(() => { o.visible = false; });
        this.high = Math.max(...d.stackY) + 0.3;
        d.picks = [0, 1].map((i) => {
          const p = makePick(i);
          p.userData.low = d.stackY[i] - 0.83;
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
        d.picks.forEach((p) => { p.position.y = this.high + (p.userData.low - this.high) * t; });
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
        while (!this.ready) { await wait(60); if (!alive(d)) return; }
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
