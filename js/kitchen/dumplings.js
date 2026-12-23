// Dumplings 饺子: pick the filling and stir it, spoon as much as you like onto each wrapper, fold
// them, fill the steamer, steam them for real, then mix a dipping sauce. Mistakes carry on: an
// overfilled wrapper will not close or bursts in the steamer, too little makes flat dumplings,
// over-steamed ones go soggy and split, and too much of one sauce spoils the dip.
import * as THREE from 'three';
import { ease } from './scene.js';
import { bin } from './heat.js';
import * as M from './models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const SPOTS = [[-1.6, 0.1], [0, 0.1], [1.6, 0.1], [-1.6, 1.5], [0, 1.5], [1.6, 1.5]];
const STEAMER = V(0, 0, -1.7);
const DISH = V(1.2, 0, 1.6);
const BIN = V(2.7, 0, 1.9);

// Filling per wrapper: the band that folds into a good dumpling, the most that still seals (but
// bursts in the steamer), and past that it will not close at all.
const FILL = [0.45, 0.8];
const SPLIT = 1.05;
const RIGHT = 0.62;
const SAUCE = {
  vinegar: { ideal: [0.35, 0.9], flaw: 'Too much vinegar: very sour' },
  soy: { ideal: [0.1, 0.6], flaw: 'Too much soy: very salty' },
  chilli: { ideal: [0.05, 0.45], flaw: 'Too much chilli oil: fiery hot' }
};
const OVERFLOW = 1.5;

const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

// The places inside the steamer: six dumplings in a ring, pointing out from the middle.
const slot = (i) => {
  const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
  return { pos: V(STEAMER.x + Math.cos(a) * 0.82, 0.02, STEAMER.z + Math.sin(a) * 0.82), rot: -a };
};

// How a dumpling sits for the filling inside it: flat and thin with too little, round and bulging with a lot.
function plump(f) {
  if (f < FILL[0]) { const t = f / FILL[0]; return V(0.75 + 0.25 * t, 0.3 + 0.7 * t * t, 0.55 + 0.45 * t); }
  if (f <= FILL[1]) return V(1, 1, 1);
  const t = Math.min(1, (f - FILL[1]) / (SPLIT - FILL[1]));
  return V(1 + 0.08 * t, 1 + 0.32 * t, 1 + 0.24 * t);
}

// The size of the spoonful sitting on a wrapper.
function dollopSize(dol, f) {
  const s = 0.45 + 1.3 * f + Math.max(0, f - FILL[1]) * 2;
  dol.userData.s = s;
  dol.scale.set(s, s * 0.62, s);
}

// Lost pieces go in a bin that pops up at the edge of the table, then it goes away again.
function toBin(d, objs) {
  const { k } = d;
  d.binJobs = (d.binJobs || 0) + 1;
  d.binQ = (d.binQ || Promise.resolve()).then(async () => {
    if (!d.binObj) {
      const b = d.binObj = bin();
      b.position.copy(BIN);
      b.scale.setScalar(0.001);
      k.stage.add(b);
      await k.tween(300, (e) => b.scale.setScalar(Math.max(0.001, e)), ease.back);
    }
    for (const o of objs) {
      if (!o) continue;
      k.stage.attach(o);
      const s0 = o.scale.clone();
      k.tween(480, (e) => o.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - 0.7 * e)));
      await k.fly(o, BIN.clone().setY(1), 480, 1.1);
      o.visible = false;
    }
    if (--d.binJobs === 0) {
      const b = d.binObj;
      d.binObj = null;
      await k.tween(260, (e) => b.scale.setScalar(Math.max(0.001, 1 - e)));
      b.visible = false;
    }
  });
  return d.binQ;
}

// The dipping dish shows the mix: level, colour, beads of chilli oil, and a puddle if it ran over.
function sauceLook(dish, sauce) {
  const { sauce: s, chilli, ginger, puddle } = dish.userData;
  const total = sauce.vinegar + sauce.soy + sauce.chilli;
  s.visible = total > 0.01;
  const lvl = Math.min(total, 1.4) / 1.4;
  s.position.y = 0.06 + 0.11 * lvl;
  const r = 0.31 + (s.position.y - 0.06) / 0.14 * 0.13;
  s.scale.set(r / 0.4, 1, r / 0.4);
  const col = new THREE.Color(0, 0, 0);
  for (const id of ['vinegar', 'soy', 'chilli']) {
    const c = new THREE.Color(M.SAUCES[id].color);
    col.r += c.r * sauce[id]; col.g += c.g * sauce[id]; col.b += c.b * sauce[id];
  }
  if (total > 0) s.material.color.copy(col.multiplyScalar(1 / total));
  chilli.position.y = s.position.y + 0.012;
  ginger.position.y = s.position.y + 0.01;
  const n = Math.min(chilli.children.length, Math.round(sauce.chilli * 50));
  chilli.children.forEach((b, i) => { b.visible = i < n; });
  puddle.visible = total > OVERFLOW;
  if (puddle.visible) {
    puddle.scale.setScalar(Math.min(3, 1.15 + (total - OVERFLOW) * 2.5));
    puddle.material.color.copy(s.material.color);
  }
}

export const dumplings = {
  id: 'dumplings',
  name: 'Dumplings',
  blurb: 'Fill them how you like, steam them, dip them',
  color: '#B5532A',
  piece: 'dumpling',
  ready: 'Dumplings are ready',
  wrapHint: 'Lid on, tied with string',
  openHint: 'Tap the steamer to open it',

  setup(k) {
    const d = { k, wrappers: [], dumplings: [], placed: 0, counts: {}, color: new THREE.Color(M.C.filling), sauce: { vinegar: 0, soy: 0, chilli: 0 } };
    d.bowl = M.bowl();
    d.filling = M.filling();
    d.filling.position.y = 0.06;
    d.bowl.add(d.filling);
    d.filling.userData.mound.visible = false;
    d.bowl.position.set(0, 0, -0.2);
    d.bowl.scale.setScalar(1.45);
    k.stage.add(d.bowl);
    return d;
  },

  steps: [
    {
      title: 'Make the filling',
      hint: 'Pick what goes in, then stir in circles',
      start(d, ui) {
        d.stir = 0;
        this.lastAngle = null;
        ui.choices(Object.entries(M.FILLINGS).map(([id, f]) => ({ id, name: f.name, swatch: hex(f.color), make: () => M.fillingHeap(id) })), (id) => this.add(d, id, ui));
      },
      portions(d) { return Object.values(d.counts).reduce((a, b) => a + b, 0); },
      // Each tap drops a handful of that ingredient into the bowl. More of it means more stirring.
      add(d, id, ui) {
        if (d.mixed) return;
        d.counts[id] = (d.counts[id] || 0) + 1;
        const { bits, mound } = d.filling.userData;
        for (let i = 0; i < 10; i++) {
          const b = M.addBit(d.filling, id, d.stir);
          const y = b.userData.home.y;
          b.position.y = y + 1.2 + Math.random() * 0.5;
          d.k.tween(380 + i * 30, (e) => { b.position.y = y + (1 - e) * 1.4; }, ease.out);
        }
        while (bits.children.length > 240) bits.remove(bits.children[0]);
        mound.visible = true;
        if (mound.material.map) mound.material.map.dispose();
        d.tex = M.fillingTexture(d.counts);
        M.paintFilling(mound, d.tex);
        d.stir *= 0.8;
        ui.hint(`${M.FILLINGS[id].name} in. Add more, or stir in circles`);
        this.apply(d, ui);
      },
      angleAt(d, e) { const p = d.k.point(e, 0.4); return Math.atan2(p.z - d.bowl.position.z, p.x - d.bowl.position.x); },
      apply(d, ui) {
        const n = this.portions(d);
        if (!n) return;
        const t = Math.min(1, d.stir);
        ui.progress(t);
        const { bits, mound } = d.filling.userData;
        for (const b of bits.children) {
          const since = Math.max(0, d.stir - b.userData.born);
          b.scale.setScalar(Math.max(0, 1 - since * 1.25) * b.userData.size);
          b.position.copy(b.userData.home).multiplyScalar(1 - Math.min(1, since) * 0.5);
        }
        const size = Math.min(1.05, 0.5 + n * 0.09);
        mound.scale.set(0.92 * size, (0.1 + t * 0.26) * size, 0.92 * size);
        if (t >= 1 && !d.mixed) {
          d.mixed = true;
          d.color = M.fillingColor(d.counts);
          if ((d.counts.ginger || 0) >= 2 && d.counts.ginger / n > 0.34) ui.flaw('Lots of ginger: quite sharp');
          ui.choicesDone();
          ui.next();
        }
      },
      stir(d, da, ui) {
        if (!this.portions(d)) { ui.hint('Pick something for the filling first'); return; }
        d.filling.userData.bits.rotation.y -= da;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui);
      },
      down(d, e) { this.lastAngle = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.lastAngle == null) return;
        const a = this.angleAt(d, e);
        let da = a - this.lastAngle;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.lastAngle = a;
        this.stir(d, da, ui);
      },
      up() { this.lastAngle = null; },
      // Two fingers turning on the screen stir as well.
      twist(d, a, ui) { this.stir(d, a * 4, ui); },
      // Pork and chive with a little cabbage, stirred well.
      async skip(d, ui) {
        if (!this.portions(d)) {
          for (const id of ['pork', 'pork', 'chive', 'cabbage']) { this.add(d, id, ui); await wait(120); }
        }
        const from = d.stir;
        await d.k.tween(900, (e) => { d.stir = from + (1 - from) * e; d.filling.userData.bits.rotation.y -= 0.12; this.apply(d, ui); });
      }
    },
    {
      title: 'Spoon it on',
      hint: 'Hold on a wrapper to spoon filling on. Longer is more',
      async start(d, ui) {
        const { k } = d;
        this.held = false;
        this.active = null;
        this.idle = 0;
        d.amt = ui.amount({ label: 'Filling', ideal: FILL });
        k.fly(d.bowl, V(0, 0, -2.35), 600, 0.3);
        k.tween(600, (e) => d.bowl.scale.setScalar(1.45 - 0.45 * e));
        k.tickers.add(this.tick = (dt) => this.spoonTick(d, ui, dt));
        for (const [x, z] of SPOTS) {
          const w = M.wrapper();
          w.position.set(x, 0.02, z);
          w.scale.setScalar(0.001);
          w.userData.fill = 0;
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
      // Filling goes on as long as the finger stays down. Nothing stops the cook adding too much.
      spoon(d, w, amount, ui) {
        if (!w.userData.dollop) {
          const dol = M.dollop(d.color, d.tex);
          dol.position.set(d.bowl.position.x, 0.7, d.bowl.position.z);
          d.k.stage.add(dol);
          w.userData.dollop = dol;
          d.k.fly(dol, V(w.position.x, 0.09, w.position.z), 360, 1.1);
        }
        const before = w.userData.fill;
        w.userData.fill += amount;
        const f = w.userData.fill;
        dollopSize(w.userData.dollop, f);
        d.amt.set(f);
        const { mound } = d.filling.userData;
        mound.scale.y = Math.max(0.05, mound.scale.y - amount * 0.02);
        ui.progress(d.wrappers.filter((x) => x.userData.fill > 0).length / 6);
        if (before <= SPLIT && f > SPLIT) ui.hint('Bulging over the edge. It may not close');
        else if (before <= FILL[1] && f > FILL[1]) ui.hint('That is very full');
        else if (before === 0) ui.hint('Hold on a wrapper to spoon filling on. Longer is more');
      },
      spoonTick(d, ui, dt) {
        if (d.spooned) return;
        if (this.held && this.active) { this.spoon(d, this.active, dt * 0.5, ui); this.idle = 0; return; }
        if (d.wrappers.length === 6 && d.wrappers.every((w) => w.userData.fill > 0)) {
          this.idle += dt;
          if (this.idle > 1.8) { d.spooned = true; ui.next(); }
        }
      },
      down(d, e, ui) {
        const w = this.nearest(d, e, d.wrappers);
        if (!w) return;
        this.active = w;
        this.held = true;
        this.spoon(d, w, 0.06, ui);
      },
      up() { this.held = false; },
      // Tops up or scrapes back each wrapper to a good spoonful.
      async skip(d, ui) {
        this.held = false;
        for (const w of d.wrappers) {
          const f = w.userData.fill;
          if (f >= FILL[0] && f <= FILL[1]) continue;
          if (f > 0) { w.userData.fill = RIGHT; dollopSize(w.userData.dollop, RIGHT); d.amt.set(RIGHT); } else this.spoon(d, w, RIGHT, ui);
          await wait(110);
        }
        if (!d.spooned) { d.spooned = true; ui.next(); }
      },
      end(d) { d.k.tickers.delete(this.tick); this.held = false; }
    },
    {
      title: 'Fold and pinch',
      hint: 'Pinch with two fingers to close each one, or tap it',
      start(d) { this.squeeze = 1; this.target = null; },
      async fold(d, w, ui) {
        if (w.userData.folded) return;
        w.userData.folded = true;
        const f = w.userData.fill;
        if (f > SPLIT) return this.split(d, w, ui);
        w.visible = false;
        w.userData.dollop.visible = false;
        const dm = M.dumpling(d.color, d.tex);
        const base = plump(f);
        dm.userData.base = base;
        dm.userData.fillAmt = f;
        dm.position.set(w.position.x, 0.02, w.position.z);
        dm.rotation.y = (Math.random() - 0.5) * 0.5;
        d.k.stage.add(dm);
        d.dumplings.push(dm);
        if (f < FILL[0]) ui.hint('A bit flat. Not much inside');
        else if (f > FILL[1]) ui.hint('Very full, but it closed');
        this.progress(d, ui);
        await d.k.tween(520, (e) => dm.scale.set(base.x, base.y * Math.max(0.05, e), base.z * (1.6 - 0.6 * e)), ease.back);
        this.check(d, ui);
      },
      // Too much filling: the edges will not meet and the wrapper tears.
      async split(d, w, ui) {
        w.userData.lost = true;
        ui.hint('Too full to close. It split');
        const dol = w.userData.dollop, s = dol.userData.s;
        this.progress(d, ui);
        d.k.puff(V(w.position.x, 0.3, w.position.z), 0.4, 0.5);
        await d.k.tween(420, (e) => {
          dol.scale.set(s * (1 + 0.5 * e), s * 0.62 * (1 - 0.45 * e), s * (1 + 0.35 * e));
          w.scale.set(1 + 0.15 * e, 1, 1 - 0.3 * e);
          w.rotation.z = 0.12 * e;
        }, ease.out);
        this.check(d, ui);
      },
      progress(d, ui) { ui.progress(d.wrappers.filter((x) => x.userData.folded).length / 6); },
      async check(d, ui) {
        if (d.folded || d.wrappers.some((x) => !x.userData.folded)) return;
        if (this.checking) return;
        this.checking = true;
        await wait(250);
        if (d.folded) return;
        d.folded = true;
        const lost = d.wrappers.filter((x) => x.userData.lost);
        const objs = lost.flatMap((w) => [w, w.userData.dollop]);
        if (!d.dumplings.length) {
          ui.ruin({ title: 'Every wrapper split', hint: 'Far too much filling. Throw them away and start again', objects: objs });
          return;
        }
        if (lost.length) ui.flaw(`${lost.length} split when folding: too full`);
        if (d.dumplings.some((x) => x.userData.fillAmt < FILL[0])) ui.flaw('Some are flat: not much filling');
        if (lost.length) await toBin(d, objs);
        ui.next();
      },
      down(d, e, ui) {
        const w = dumplings.steps[1].nearest(d, e, d.wrappers.filter((x) => !x.userData.folded));
        if (w) this.fold(d, w, ui);
      },
      // A pinch closes the next open wrapper: it creases as the fingers come together, and an
      // overfilled one bulges out until it gives.
      twoDown(d) {
        this.squeeze = 1;
        this.target = d.wrappers.find((x) => !x.userData.folded) || null;
      },
      pinch(d, r, ui) {
        const w = this.target;
        if (!w || w.userData.folded) return;
        this.squeeze *= r;
        const t = Math.min(1, Math.max(0, (1 - this.squeeze) / 0.4));
        const s = w.userData.dollop.userData.s, over = w.userData.fill > SPLIT ? 0.5 : 0;
        w.scale.set(1, 1, 1 - 0.45 * t);
        w.userData.dollop.scale.set(s * (1 + over * t), s * 0.62 * (1 + 0.6 * t), s * (1 - 0.3 * t + over * t));
        if (t >= 1) {
          w.scale.set(1, 1, 1);
          this.fold(d, w, ui);
          this.squeeze = 1;
          this.target = d.wrappers.find((x) => !x.userData.folded) || null;
        }
      },
      twoUp(d) {
        const w = this.target;
        if (w && !w.userData.folded) { w.scale.set(1, 1, 1); dollopSize(w.userData.dollop, w.userData.fill); }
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
        d.placed = 0;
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
        ui.progress(d.placed / d.dumplings.length);
        const r0 = dm.rotation.y;
        d.k.tween(450, (e) => { dm.rotation.y = r0 + (s.rot - r0) * e; });
        await d.k.fly(dm, s.pos, 450, 0.7);
        if (d.placed === d.dumplings.length && !d.inSteamer) { d.inSteamer = true; ui.next(); }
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
        this.peek = false;
        this.h = null;
        d.lid = M.lid();
        d.lid.position.set(0, 0, 1.75);
        d.lid.scale.setScalar(0.001);
        d.k.stage.add(d.lid);
        await pop(d.k, d.lid, 0.62, 450);
      },
      async lidOn(d, ui) {
        if (this.phase !== 'lid') return;
        this.phase = 'moving';
        d.k.tween(500, (e) => d.lid.scale.setScalar(0.62 + 0.38 * e));
        await d.k.fly(d.lid, V(STEAMER.x, 0.52, STEAMER.z), 500, 0.9);
        this.phase = 'heat';
        // Overfilled ones hold for a while, then split open as the filling swells.
        d.dumplings.forEach((dm, i) => { if (dm.userData.fillAmt > FILL[1]) dm.userData.burstAt = 0.45 + ((i * 0.29) % 0.4); });
        this.lidY = 0;
        this.lastSog = 0;
        const h = this.h = ui.heat({ food: 'dumpling batch', kind: 'boil', ruin: 'soggy and split', cookS: 6, goodS: 3.5, overS: 2.5, objects: d.dumplings.slice(), action: 'Lift the lid', look: (t) => this.soggy(d, t) });
        ui.hint('Steaming. Hold the lid to peek');
        d.k.tickers.add(this.tick = (dt) => this.steamTick(d, ui, dt));
        h.done.then((how) => this.reveal(d, ui, how));
      },
      steamTick(d, ui, dt) {
        const h = this.h;
        if (!h || this.phase !== 'heat' || h.state === 'off' || h.state === 'ruined') return;
        // Lifting the lid to look lets the steam out, so it cooks only while the lid is on.
        h.on = !this.peek;
        this.lidY += ((this.peek ? 1 : 0) - this.lidY) * Math.min(1, dt * 10);
        const p = this.lidY;
        d.lid.position.set(STEAMER.x, 0.52 + 1.3 * p, STEAMER.z - 1.1 * p);
        d.lid.rotation.x = -0.9 * p;
        const lv = h.level;
        if (lv < 1) for (const dm of d.dumplings) M.cookDumpling(dm, lv);
        for (const dm of d.dumplings) {
          if (dm.userData.burstAt == null || dm.userData.burst || lv < dm.userData.burstAt) continue;
          M.burst(dm);
          d.k.puff(dm.position.clone().setY(0.6), 0.3, 0.6);
          ui.hint('Pop. One burst in there');
        }
        if (!this.peek) {
          if (Math.random() < dt * (1.5 + lv * 5)) {
            const a = Math.random() * Math.PI * 2;
            d.k.puff(V(STEAMER.x + Math.cos(a) * 1.5, 0.9, STEAMER.z + Math.sin(a) * 1.5), 0.3, 0.8);
          }
          d.lid.position.y += Math.abs(Math.sin(performance.now() / 70)) * 0.012 * Math.min(1, lv);
        }
      },
      // Left too long they turn pale and slack, and one after another the skins give way.
      soggy(d, t) {
        this.lastSog = t;
        const sag = Math.sqrt(t);
        d.dumplings.forEach((dm, i) => {
          const u = dm.userData;
          if (!u.cookedCol) { u.cookedCol = dm.material.color.clone(); u.cookedRough = dm.material.roughness; u.cookedScale = dm.scale.clone(); }
          dm.material.color.copy(u.cookedCol).lerp(new THREE.Color(0xD6D0C0), sag * 0.85);
          dm.material.roughness = u.cookedRough + (0.95 - u.cookedRough) * sag;
          if (dm.material.emissive) dm.material.emissive.setHex(0x2A2418).multiplyScalar(1 - sag);
          const s = u.cookedScale;
          dm.scale.set(s.x * (1 + 0.06 * sag), s.y * (1 - 0.25 * sag), s.z * (1 + 0.06 * sag));
          if (t > 0.3 + (i % 6) * 0.1) u.spill.visible = true;
        });
        // Ruined: the lid comes off so the cook can see the mess before it goes in the bin.
        if (t >= 1 && this.phase === 'heat') {
          this.phase = 'ruined';
          d.lid.rotation.x = 0;
          d.k.fly(d.lid, V(3.4, 0.2, -0.6), 700, 1.6).then(() => { d.lid.visible = false; });
        }
      },
      async reveal(d, ui, how) {
        this.phase = 'done';
        d.k.tickers.delete(this.tick);
        for (let i = 0; i < 14; i++) d.k.puff(V(STEAMER.x, 0.8, STEAMER.z), 2, 1.3);
        await d.k.fly(d.lid, V(3.4, 0.2, -0.6), 700, 1.6);
        d.lid.visible = false;
        d.lid.rotation.x = 0;
        if (how === 'over') {
          ui.flaw('Steamed a bit long: soft and soggy');
          // Even just past the mark, they come out a little pale and slack.
          this.soggy(d, Math.max(0.28, this.lastSog || 0));
        }
        const burst = d.dumplings.filter((x) => x.userData.burst);
        if (burst.length && burst.length === d.dumplings.length) {
          ui.ruin({ title: 'The dumplings burst', hint: 'Too much filling. Throw them away and start again', objects: d.dumplings });
          return;
        }
        if (burst.length) {
          ui.flaw(`${burst.length} burst in the steamer: too full`);
          ui.hint(burst.length === 1 ? 'One burst open. Into the bin' : `${burst.length} burst open. Into the bin`);
          await wait(800);
          await toBin(d, burst);
          d.dumplings = d.dumplings.filter((x) => !x.userData.burst);
        }
        ui.next();
      },
      down(d, e, ui) {
        if (this.phase === 'lid') {
          if (d.k.pick(e, [d.lid])) this.drag = true;
          else this.lidOn(d, ui);
        } else if (this.phase === 'heat' && d.k.pick(e, [d.lid, d.steamer])) this.peek = true;
      },
      move(d, e) {
        if (this.phase === 'lid' && this.drag) {
          const p = d.k.point(e, 0.4);
          d.lid.position.set(p.x, 0.4, p.z);
        }
      },
      up(d, e, ui) {
        this.peek = false;
        if (this.phase === 'lid' && this.drag) { this.drag = false; this.lidOn(d, ui); }
      },
      // Only puts the lid on: the steaming itself is up to the cook.
      async skip(d, ui) { if (this.phase === 'lid') await this.lidOn(d, ui); },
      end(d) { this.peek = false; d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Dipping sauce',
      hint: 'Pick a sauce, hold to pour, mix as you like',
      hintTilt: 'Pick a sauce, tilt your phone to pour, mix as you like',
      async start(d, ui) {
        this.lean = 0;
        this.held = false;
        this.finished = false;
        this.poured = false;
        this.idle = 0;
        d.sauce = { vinegar: 0, soy: 0, chilli: 0 };
        d.dish = M.dipDish();
        d.dish.position.copy(DISH);
        d.dish.scale.setScalar(0.001);
        d.k.stage.add(d.dish);
        d.bottles = {};
        const homes = { vinegar: V(DISH.x + 0.95, 0, DISH.z - 0.45), soy: V(DISH.x + 0.15, 0, DISH.z - 0.95), chilli: V(DISH.x - 0.75, 0, DISH.z - 0.55) };
        for (const id of ['vinegar', 'soy', 'chilli']) {
          const b = M.bottle(id);
          b.position.copy(homes[id]);
          b.userData.home = homes[id];
          b.userData.tilt = 0;
          b.scale.setScalar(0.001);
          d.k.stage.add(b);
          d.bottles[id] = b;
        }
        this.select(d, 'vinegar', ui);
        ui.choices([
          ...['vinegar', 'soy', 'chilli'].map((id) => ({ id, name: M.SAUCES[id].name, swatch: hex(M.SAUCES[id].color), make: () => M.bottle(id) })),
          { id: 'ginger', name: 'Ginger', swatch: hex(M.C.ginger), make: () => M.fillingHeap('ginger') }
        ], (id) => (id === 'ginger' ? this.ginger(d) : this.select(d, id, ui)));
        pop(d.k, d.dish, 1.2);
        for (const b of Object.values(d.bottles)) { pop(d.k, b); await wait(80); }
        d.k.tickers.add(this.tick = (dt) => this.pourTick(d, ui, dt));
      },
      select(d, id, ui) {
        this.sel = id;
        this.amt = ui.amount({ label: M.SAUCES[id].name, ideal: SAUCE[id].ideal });
        this.amt.set(d.sauce[id]);
        if (this.poured) ui.hint(`${ui.tilting ? 'Tilt' : 'Hold'} to pour the ${M.SAUCES[id].name.toLowerCase()}`);
        this.idle = 0;
      },
      // Shredded ginger on top, as much as the cook likes.
      ginger(d) {
        const g = d.dish.userData.ginger;
        if (!g.visible) g.visible = true;
        else if (g.children.length < 30) {
          for (let i = 0; i < 4; i++) {
            const s = g.children[i % 6].clone();
            s.position.set((Math.random() - 0.5) * 0.45, 0, (Math.random() - 0.5) * 0.45);
            s.rotation.y = Math.random() * 3;
            g.add(s);
          }
        }
        this.idle = 0;
      },
      pourTick(d, ui, dt) {
        if (this.finished) return;
        const pose = V(DISH.x + 0.3, 0.9, DISH.z - 0.2);
        for (const [id, b] of Object.entries(d.bottles)) {
          // Holding pours fully; tilting the phone pours as far as it leans (either way).
          const target = id === this.sel ? (this.held ? 1 : Math.min(1, this.lean * 1.6)) : 0;
          b.userData.tilt += (target - b.userData.tilt) * Math.min(1, dt * 8);
          const t = b.userData.tilt;
          b.position.lerpVectors(b.userData.home, pose, t);
          b.rotation.z = 1.95 * t;
        }
        if (d.bottles[this.sel].userData.tilt > 0.8) {
          d.sauce[this.sel] += dt * 0.42;
          this.poured = true;
          this.idle = 0;
          this.amt.set(d.sauce[this.sel]);
          sauceLook(d.dish, d.sauce);
          const total = d.sauce.vinegar + d.sauce.soy + d.sauce.chilli;
          ui.progress(Math.min(1, total / 1.2));
          if (total > OVERFLOW) ui.hint('It is running over the rim');
        } else if (this.poured && !this.held) {
          this.idle += dt;
          if (this.idle > 2.4) this.finish(d, ui);
        }
      },
      async finish(d, ui) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        for (const id of ['vinegar', 'soy', 'chilli']) if (d.sauce[id] > SAUCE[id].ideal[1]) ui.flaw(SAUCE[id].flaw);
        if (d.sauce.vinegar + d.sauce.soy + d.sauce.chilli > OVERFLOW) ui.flaw('The sauce ran over the dish');
        ui.choicesDone();
        this.amt.done();
        await wait(300);
        d.k.tickers.delete(this.tick);
        await Promise.all(Object.values(d.bottles).map((b, i) => d.k.fly(b, V(4.5, 0, 0.6 + i * 0.5), 500, 0.2).then(() => { b.visible = false; })));
        ui.next();
      },
      down() { this.held = true; },
      up() { this.held = false; },
      tilt(d, t) { this.lean = Math.max(Math.abs(t.x), Math.abs(t.y)); },
      // A classic mix: mostly vinegar, a splash of soy, a little chilli oil and ginger.
      async skip(d, ui) {
        if (this.finished) return;
        this.held = false;
        const from = { ...d.sauce }, to = { vinegar: 0.6, soy: 0.3, chilli: 0.2 };
        d.dish.userData.ginger.visible = true;
        await d.k.tween(900, (e) => {
          for (const id in to) d.sauce[id] = from[id] + (to[id] - from[id]) * e;
          sauceLook(d.dish, d.sauce);
        });
        this.finish(d, ui);
      },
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
    // A moment to read how they turned out before the toppings tray takes over the card.
    await wait(1800);
  },

  // Everything cooked and on the table at once, for someone opening a gift.
  setupServed(k) {
    const d = this.setup(k);
    d.bowl.visible = false;
    d.counts = { pork: 2, chive: 1, cabbage: 1 };
    d.color = M.fillingColor(d.counts);
    d.tex = M.fillingTexture(d.counts);
    d.steamer = M.steamer();
    d.steamer.position.copy(STEAMER);
    k.stage.add(d.steamer);
    for (let i = 0; i < 6; i++) {
      const dm = M.dumpling(d.color, d.tex);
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
    d.sauce = { vinegar: 0.6, soy: 0.3, chilli: 0.2 };
    d.dish.userData.ginger.visible = true;
    sauceLook(d.dish, d.sauce);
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
