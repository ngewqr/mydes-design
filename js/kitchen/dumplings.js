// Dumplings 饺子: stir the filling, spoon it onto wrappers, fold them, fill the steamer, steam,
// pour the dipping vinegar. Each step has the words shown on screen, pointer handlers and a skip.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const SPOTS = [[-1.6, 0.1], [0, 0.1], [1.6, 0.1], [-1.6, 1.5], [0, 1.5], [1.6, 1.5]];
const STEAMER = V(0, 0, -1.7);
const DISH = V(1.2, 0, 1.6);

const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The places inside the steamer: six dumplings in a ring, pointing out from the middle.
const slot = (i) => {
  const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
  return { pos: V(STEAMER.x + Math.cos(a) * 0.82, 0.02, STEAMER.z + Math.sin(a) * 0.82), rot: -a };
};

export const dumplings = {
  id: 'dumplings',
  name: 'Dumplings',
  blurb: 'Pleat them, steam them, dip them in vinegar',
  color: '#B5532A',
  piece: 'dumpling',
  ready: 'Dumplings are ready',
  wrapHint: 'Lid on, tied with string',
  openHint: 'Tap the steamer to open it',

  setup(k) {
    const d = { k, wrappers: [], dollops: [], dumplings: [], placed: 0 };
    d.bowl = M.bowl();
    d.filling = M.filling();
    d.filling.position.y = 0.06;
    d.bowl.add(d.filling);
    d.filling.userData.mound.scale.set(0.9, 0.12, 0.9);
    d.bowl.position.set(0, 0, -0.2);
    d.bowl.scale.setScalar(1.45);
    k.stage.add(d.bowl);
    return d;
  },

  steps: [
    {
      title: 'Mix the filling',
      hint: 'Stir in circles',
      start(d) { d.stir = 0; d.lastAngle = null; },
      angleAt(d, e) { const p = d.k.point(e, 0.4); return Math.atan2(p.z - d.bowl.position.z, p.x - d.bowl.position.x); },
      apply(d, ui) {
        const t = Math.min(1, d.stir);
        ui.progress(t);
        const { bits, mound } = d.filling.userData;
        bits.children.forEach((b, i) => {
          const s = Math.max(0, 1 - t * 1.25 + (i % 7) * 0.02);
          b.scale.setScalar(s * (0.7 + (i % 5) * 0.16));
          b.position.copy(b.userData.home).multiplyScalar(1 - t * 0.5);
        });
        mound.scale.set(0.9 - t * 0.04, 0.12 + t * 0.26, 0.9 - t * 0.04);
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
        d.filling.userData.bits.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      up() { this.lastAngle = null; },
      // Two fingers turning on the screen stir as well.
      twist(d, a, ui) {
        d.filling.userData.bits.rotation.y -= a * 1.5;
        d.stir += Math.abs(a) * 1.5 / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      async skip(d, ui) {
        const from = d.stir;
        await d.k.tween(900, (e) => { d.stir = from + (1 - from) * e; d.filling.userData.bits.rotation.y -= 0.12; this.apply(d, ui); });
      }
    },
    {
      title: 'Spoon it on',
      hint: 'Tap each wrapper',
      async start(d) {
        const { k } = d;
        k.fly(d.bowl, V(0, 0, -2.35), 600, 0.3);
        k.tween(600, (e) => d.bowl.scale.setScalar(1.45 - 0.45 * e));
        for (const [x, z] of SPOTS) {
          const w = M.wrapper();
          w.position.set(x, 0.02, z);
          w.scale.setScalar(0.001);
          k.stage.add(w);
          d.wrappers.push(w);
          pop(k, w);
          await wait(70);
        }
      },
      nearest(d, e, list) {
        const p = d.k.point(e, 0);
        let best = null, bd = 0.85;
        for (const w of list) { const dist = flat(p, w.position); if (dist < bd) { bd = dist; best = w; } }
        return best;
      },
      async fill(d, w, ui) {
        w.userData.filled = true;
        const dol = M.dollop();
        dol.position.set(d.bowl.position.x, 0.7, d.bowl.position.z);
        d.k.stage.add(dol);
        w.userData.dollop = dol;
        const left = d.wrappers.filter((x) => !x.userData.filled).length;
        d.filling.userData.mound.scale.multiplyScalar(0.94);
        ui.progress(1 - left / 6);
        await d.k.fly(dol, V(w.position.x, 0.09, w.position.z), 420, 1.1);
        if (!left && !d.spooned) { d.spooned = true; ui.next(); }
      },
      down(d, e, ui) {
        const w = this.nearest(d, e, d.wrappers.filter((x) => !x.userData.filled));
        if (w) this.fill(d, w, ui);
      },
      async skip(d, ui) {
        for (const w of d.wrappers.filter((x) => !x.userData.filled)) { this.fill(d, w, ui); await wait(110); }
      }
    },
    {
      title: 'Fold and pinch',
      hint: 'Pinch with two fingers to fold each one, or tap it',
      start(d) { this.squeeze = 1; },
      async fold(d, w, ui) {
        w.userData.folded = true;
        w.visible = false;
        w.userData.dollop.visible = false;
        const dm = M.dumpling();
        dm.position.set(w.position.x, 0.02, w.position.z);
        dm.rotation.y = (Math.random() - 0.5) * 0.5;
        d.k.stage.add(dm);
        d.dumplings.push(dm);
        const left = d.wrappers.filter((x) => !x.userData.folded).length;
        ui.progress(1 - left / 6);
        await d.k.tween(520, (e) => dm.scale.set(1, Math.max(0.05, e), 1.6 - 0.6 * e), ease.back);
        if (!left && !d.folded) { d.folded = true; ui.next(); }
      },
      down(d, e, ui) {
        const w = dumplings.steps[1].nearest(d, e, d.wrappers.filter((x) => !x.userData.folded));
        if (w) this.fold(d, w, ui);
      },
      // A pinch closes the next open wrapper: it creases as the fingers come together.
      twoDown(d) {
        this.squeeze = 1;
        this.target = d.wrappers.find((x) => !x.userData.folded) || null;
      },
      pinch(d, r, ui) {
        const w = this.target;
        if (!w || w.userData.folded) return;
        this.squeeze *= r;
        const t = Math.min(1, Math.max(0, (1 - this.squeeze) / 0.4));
        w.scale.set(1, 1, 1 - 0.45 * t);
        w.userData.dollop.scale.set(1, 1 + 0.6 * t, 1 - 0.3 * t);
        if (t >= 1) {
          w.scale.set(1, 1, 1);
          this.fold(d, w, ui);
          this.squeeze = 1;
          this.target = d.wrappers.find((x) => !x.userData.folded) || null;
        }
      },
      twoUp(d) {
        const w = this.target;
        if (w && !w.userData.folded) { w.scale.set(1, 1, 1); w.userData.dollop.scale.set(1, 1, 1); }
      },
      async skip(d, ui) {
        for (const w of d.wrappers.filter((x) => !x.userData.folded)) { w.scale.set(1, 1, 1); this.fold(d, w, ui); await wait(120); }
      }
    },
    {
      title: 'Into the steamer',
      hint: 'Drag or tap each dumpling',
      async start(d) {
        const { k } = d;
        k.fly(d.bowl, V(5, 0, -2.3), 600, 0.2).then(() => { d.bowl.visible = false; });
        d.steamer = M.steamer();
        d.steamer.position.set(STEAMER.x, 0, STEAMER.z);
        d.steamer.scale.setScalar(0.001);
        k.stage.add(d.steamer);
        d.dumplings.forEach((dm, i) => {
          dm.userData.home = V(SPOTS[i][0], 0.02, SPOTS[i][1] + 0.8);
          k.fly(dm, dm.userData.home, 500, 0.2);
        });
        await pop(k, d.steamer, 1, 500);
      },
      async place(d, dm, ui) {
        dm.userData.placed = true;
        const s = slot(d.placed++);
        ui.progress(d.placed / 6);
        const r0 = dm.rotation.y;
        d.k.tween(450, (e) => { dm.rotation.y = r0 + (s.rot - r0) * e; });
        await d.k.fly(dm, s.pos, 450, 0.7);
        if (d.placed === 6 && !d.inSteamer) { d.inSteamer = true; ui.next(); }
      },
      down(d, e) {
        const dm = d.k.pick(e, d.dumplings.filter((x) => !x.userData.placed));
        this.drag = dm ? { dm, x: e.clientX, y: e.clientY, moved: false } : null;
      },
      move(d, e) {
        if (!this.drag) return;
        if (Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 8) this.drag.moved = true;
        if (!this.drag.moved) return;
        const p = d.k.point(e, 0.3);
        this.drag.dm.position.set(p.x, 0.3, p.z);
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g) return;
        if (!g.moved || flat(g.dm.position, STEAMER) < d.steamer.userData.r + 0.2) this.place(d, g.dm, ui);
        else d.k.fly(g.dm, g.dm.userData.home, 350, 0.3);
      },
      async skip(d, ui) {
        this.drag = null;
        for (const dm of d.dumplings.filter((x) => !x.userData.placed)) { this.place(d, dm, ui); await wait(130); }
      }
    },
    {
      title: 'Steam them',
      hint: 'Put the lid on',
      async start(d) {
        this.phase = 'lid';
        this.held = false;
        d.steamT = 0;
        d.lid = M.lid();
        d.lid.position.set(0, 0, 1.75);
        d.lid.scale.setScalar(0.001);
        d.k.stage.add(d.lid);
        await pop(d.k, d.lid, 0.62, 450);
      },
      async lidOn(d, ui) {
        this.phase = 'moving';
        d.k.tween(500, (e) => d.lid.scale.setScalar(0.62 + 0.38 * e));
        await d.k.fly(d.lid, V(STEAMER.x, 0.52, STEAMER.z), 500, 0.9);
        this.phase = 'hold';
        ui.hint('Press and hold to steam');
        d.k.tickers.add(this.tick = (dt) => this.steamTick(d, ui, dt));
      },
      steamTick(d, ui, dt) {
        if (this.phase !== 'hold') return;
        if (this.held) {
          d.steamT = Math.min(1, d.steamT + dt / 2.6);
          ui.progress(d.steamT);
          if (Math.random() < 0.5) {
            const a = Math.random() * Math.PI * 2;
            d.k.puff(V(STEAMER.x + Math.cos(a) * 1.5, 0.9, STEAMER.z + Math.sin(a) * 1.5), 0.3, 0.8);
          }
          d.lid.position.y = 0.52 + Math.abs(Math.sin(performance.now() / 70)) * 0.02;
          if (d.steamT >= 1) this.reveal(d, ui);
        }
      },
      async reveal(d, ui) {
        this.phase = 'done';
        d.k.tickers.delete(this.tick);
        d.dumplings.forEach(M.steam);
        for (let i = 0; i < 14; i++) d.k.puff(V(STEAMER.x, 0.8, STEAMER.z), 2, 1.3);
        await d.k.fly(d.lid, V(3.4, 0.2, -0.6), 700, 1.6);
        d.lid.visible = false;
        ui.next();
      },
      down(d, e, ui) {
        if (this.phase === 'lid') {
          if (d.k.pick(e, [d.lid])) this.drag = true;
          else this.lidOn(d, ui);
        } else if (this.phase === 'hold') this.held = true;
      },
      move(d, e) {
        if (this.phase === 'lid' && this.drag) {
          const p = d.k.point(e, 0.4);
          d.lid.position.set(p.x, 0.4, p.z);
        }
      },
      up(d, e, ui) {
        this.held = false;
        if (this.phase === 'lid' && this.drag) { this.drag = false; this.lidOn(d, ui); }
      },
      async skip(d, ui) {
        if (this.phase === 'lid') await this.lidOn(d, ui);
        this.held = true;
      },
      end() { this.held = false; }
    },
    {
      title: 'Dipping sauce',
      hint: 'Press and hold to pour the vinegar',
      hintTilt: 'Tilt your phone to pour the vinegar',
      async start(d) {
        this.pour = 0;
        this.lean = 0;
        this.held = false;
        this.finished = false;
        d.dish = M.dipDish();
        d.dish.position.copy(DISH);
        d.dish.scale.setScalar(0.001);
        d.bottle = M.bottle();
        d.bottle.position.set(DISH.x + 0.95, 0, DISH.z - 0.4);
        d.bottle.scale.setScalar(0.001);
        d.k.stage.add(d.dish, d.bottle);
        pop(d.k, d.dish, 1.2);
        await pop(d.k, d.bottle);
        d.k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
      },
      pourTick(d, dt) {
        const b = d.bottle;
        // Holding pours fully; tilting the phone pours as far as it leans (either way).
        const target = this.held ? 1 : Math.min(1, this.lean * 1.6);
        b.userData.tilt = (b.userData.tilt || 0) + (target - (b.userData.tilt || 0)) * Math.min(1, dt * 8);
        const t = b.userData.tilt;
        b.position.set(DISH.x + 0.95 - 0.65 * t, 0.9 * t, DISH.z - 0.4 + 0.2 * t);
        b.rotation.z = 1.95 * t;
        if (t > 0.8 && this.pour < 1) {
          this.pour = Math.min(1, this.pour + dt / 1.6);
          this.ui.progress(this.pour);
          const s = d.dish.userData.sauce;
          s.visible = true;
          s.scale.set(0.55 + 0.45 * this.pour, 1, 0.55 + 0.45 * this.pour);
          s.position.y = 0.06 + 0.07 * this.pour;
          if (this.pour >= 1) this.finish(d);
        }
      },
      async finish(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        d.dish.userData.ginger.visible = true;
        d.dish.userData.ginger.position.y = 0.14;
        await wait(450);
        d.k.tickers.delete(this.tick);
        await d.k.fly(d.bottle, V(4.5, 0, 1.2), 500, 0.2);
        d.bottle.visible = false;
        this.ui.next();
      },
      down() { this.held = true; },
      up() { this.held = false; },
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      async skip() { this.held = true; },
      end() { this.held = false; this.lean = 0; }
    }
  ],

  // The table once cooking is done: open steamer, vinegar and chopsticks.
  async serve(d) {
    d.sticks = M.chopsticks();
    d.sticks.position.set(-1.25, 0.02, 1.75);
    d.sticks.rotation.y = 0.6;
    d.sticks.scale.setScalar(0.001);
    d.k.stage.add(d.sticks);
    await pop(d.k, d.sticks, 1);
    d.ticker = (dt, now) => { if (Math.random() < dt * 3) d.k.puff(V(STEAMER.x, 0.5, STEAMER.z), 1.6, 0.8); };
    d.k.tickers.add(d.ticker);
  },

  // Everything cooked and on the table at once, for someone opening a gift.
  setupServed(k) {
    const d = this.setup(k);
    d.bowl.visible = false;
    d.steamer = M.steamer();
    d.steamer.position.copy(STEAMER);
    k.stage.add(d.steamer);
    for (let i = 0; i < 6; i++) {
      const dm = M.dumpling();
      const s = slot(i);
      dm.position.copy(s.pos);
      dm.rotation.y = s.rot;
      M.steam(dm);
      dm.userData.placed = true;
      k.stage.add(dm);
      d.dumplings.push(dm);
    }
    d.dish = M.dipDish();
    d.dish.position.copy(DISH);
    d.dish.scale.setScalar(1.2);
    d.dish.userData.sauce.visible = true;
    d.dish.userData.sauce.position.y = 0.13;
    d.dish.userData.ginger.visible = true;
    d.dish.userData.ginger.position.y = 0.14;
    k.stage.add(d.dish);
    d.sticks = M.chopsticks();
    d.sticks.position.set(-1.25, 0.02, 1.75);
    d.sticks.rotation.y = 0.6;
    k.stage.add(d.sticks);
    return d;
  },

  // Lid and red string on, ready to give.
  async wrap(d, instant = false) {
    if (d.ticker) d.k.tickers.delete(d.ticker);
    if (!d.lid) { d.lid = M.lid(); d.k.stage.add(d.lid); }
    d.lid.visible = true;
    d.lid.scale.setScalar(1);
    d.ribbon = d.ribbon || M.ribbon();
    d.ribbon.position.set(STEAMER.x, 0, STEAMER.z);
    d.k.stage.add(d.ribbon);
    if (instant) {
      d.lid.position.set(STEAMER.x, 0.52, STEAMER.z);
      d.ribbon.scale.setScalar(1);
      return;
    }
    d.ribbon.scale.setScalar(0.001);
    await d.k.fly(d.lid, V(STEAMER.x, 0.52, STEAMER.z), 600, 1.4);
    await d.k.tween(500, (e) => d.ribbon.scale.set(Math.max(0.001, e), 1, Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    await d.k.tween(400, (e) => d.ribbon.scale.setScalar(Math.max(0.001, 1 - e)));
    d.ribbon.visible = false;
    for (let i = 0; i < 12; i++) d.k.puff(V(STEAMER.x, 0.8, STEAMER.z), 2, 1.2);
    await d.k.fly(d.lid, V(3.4, 0.2, -0.6), 700, 1.6);
    d.lid.visible = false;
    d.ticker = () => { if (Math.random() < 0.05) d.k.puff(V(STEAMER.x, 0.5, STEAMER.z), 1.6, 0.8); };
    d.k.tickers.add(d.ticker);
  },

  eatables(d) { return d.dumplings.filter((x) => x.visible && !x.userData.eaten); },

  // Chopsticks pick it up, dip it, and it is gone in two bites.
  async bite(d, dm) {
    const { k } = d;
    dm.userData.eaten = true;
    const sticks = d.sticks;
    const home = sticks.position.clone(), r0 = sticks.rotation.y;
    await k.fly(sticks, V(dm.position.x + 0.9, 0.45, dm.position.z), 300, 0.4);
    const lift = V(dm.position.x, 0.9, dm.position.z);
    k.fly(sticks, V(lift.x + 0.9, 1.25, lift.z), 260, 0);
    await k.fly(dm, lift, 260, 0);
    const dip = V(d.dish.position.x, 0.45, d.dish.position.z);
    k.fly(sticks, V(dip.x + 0.9, 0.8, dip.z), 380, 0.5);
    await k.fly(dm, dip, 380, 0.5);
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1), 0.7);
    k.fly(sticks, mouth.clone().add(V(0.9, 0.3, 0)), 420, 0.3);
    await k.fly(dm, mouth, 420, 0.3, ease.in);
    dm.visible = false;
    await k.fly(sticks, home, 350, 0.3);
    sticks.rotation.y = r0;
  }
};
ease.in = (t) => t * t * t;
