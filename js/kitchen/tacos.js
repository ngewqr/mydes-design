// Tacos: warm the tortillas on a hot pan (they can burn), cook any filling you like (it can burn
// too), spoon in as much as you like, pinch the shells into a stand, pile on toppings, squeeze
// a lime. Too much filling drips, spills or splits the shell; too many toppings fall off; too
// much lime is sour. Every rich gesture also has a plain one (tap, drag, press and hold).
import * as THREE from 'three';
import { ease } from './scene.js';
import * as TM from './tacos-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);
const easeIn = (t) => t * t * t;
// Runs after the gesture code has finished with this event (a second finger or a flick may follow).
const after = (fn) => Promise.resolve().then(fn);

const COMAL = V(0, 0, -0.55);
const PAN_SPOTS = [[-0.68, -0.68], [0.68, -0.68], [-0.68, 0.68], [0.68, 0.68]].map(([x, z]) => V(COMAL.x + x, 0.075, COMAL.z + z));
const RAW = V(-1.65, 0, 1.75);
const WARM = V(1.55, 0, 1.7);
const SKILLET = V(0, 0, -0.45);
const HOLDER = V(0, 0, 0.75);
const LIME = V(1.45, 0, 2.0);
const SPINE = 0.1; // the slab top of the holder, where each shell's spine rests

const slotPos = (i) => V(HOLDER.x + TM.SLOT_X[i], SPINE, HOLDER.z);
// Flat tortillas waiting for filling, in a row behind where the stand will go.
const FLAT = TM.SLOT_X.map((x) => V(x, 0.03, -0.8));
const SKILLET_FRONT = V(0, 0, 1.75);

// The free amounts, and the bands that work.
const HANDFUL = 0.15, PAN_OK = [0.3, 0.76];       // handfuls in the pan
const SPOONFUL = 0.25, SPOON_OK = [0.45, 0.8];    // per taco; past it drips when eaten
const SPILL = 1.05, SPLIT = 1.4;                  // filling that spills when folded, or splits the shell
const TOP_PIECES = 16, TOP_OK = [0.3, 0.8], TOP_FALL = 1.1;
const LIME_OK = [0.3, 0.7];

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const FILL_CHIPS = ['beef', 'chicken', 'pork', 'beans', 'mushroom', 'peppers', 'onion'].map((id) => ({ id, name: TM.FILLS[id].name, swatch: hex(TM.FILLS[id].raw), make: () => TM.handful(id) }));
const TOP_CHIPS = Object.entries(TM.TOPS).map(([id, x]) => ({ id, name: x.name, swatch: x.swatch, make: () => TM.pinch(id) }));

// Steam from whatever is hot, now and then.
const steamy = (k, at, spread, size, chance) => { if (Math.random() < chance) k.puff(at, spread, size); };

function newTaco(k, i) {
  const t = TM.tortilla();
  t.userData.slot = i;
  t.userData.toppings = 0;
  t.userData.salsa = false;
  return t;
}

// A finished taco: toasted shell, mince, lettuce, cheese, tomato and avocado.
function dress(t, k) {
  TM.toast(t, 1);
  TM.fold(t, 1);
  const f = TM.filling();
  t.add(f);
  t.userData.filled = f;
  for (let j = 0; j < 10; j++) t.add(placeOn(TM.shred(j % 2 ? 'cheese' : 'lettuce'), j));
  t.userData.toppings = 10;
  for (let j = 0; j < 4; j++) t.add(placeOn(TM.dice(j % 2 ? 'avocado' : 'tomato'), j, 0.06));
  t.userData.salsa = true;
  t.add(TM.hitBox());
}

// Where the n-th topping sits inside a shell (local to the shell).
function topSpot(n, lift = 0) {
  const z = ((n * 0.37) % 1 - 0.5) * 0.72;
  const x = (((n * 0.61) % 1) - 0.5) * 0.2;
  return V(x, 0.38 + lift + Math.random() * 0.05 - Math.abs(z) * 0.12, z);
}
function placeOn(obj, n, lift = 0) {
  obj.position.copy(topSpot(n, lift));
  return obj;
}

export const tacos = {
  id: 'tacos',
  name: 'Tacos',
  blurb: 'Warm the tortillas, fill them up, squeeze on lime',
  color: '#2E7D4F',
  piece: 'taco',
  ready: 'Tacos are ready',
  wrapHint: 'Into a paper box, tied with string',
  openHint: 'Tap the box to open it',

  setup(k) {
    const d = { k, tortillas: [], raw: [], warm: [], tacos: [] };
    d.comal = TM.comal();
    d.comal.position.copy(COMAL);
    d.warmer = TM.warmer();
    d.warmer.position.copy(WARM);
    k.stage.add(d.comal, d.warmer);
    for (let i = 0; i < 4; i++) {
      const t = newTaco(k, i);
      t.position.set(RAW.x, 0.02 + i * 0.04, RAW.z);
      t.rotation.y = Math.random() * 3;
      t.userData.st = 'raw';
      k.stage.add(t);
      d.tortillas.push(t);
      d.raw.push(t);
    }
    return d;
  },

  steps: [
    {
      title: 'Warm the tortillas',
      hint: 'Tap to lay the tortillas on the hot pan',
      start(d, ui) {
        this.h = null;
        this.objs = [];
        this.g = null;
        this.taken = false;
        this.autoFlip = false;
        d.warmed = 0;
        d.k.tickers.add(this.tick = (dt) => this.frame(d, ui, dt));
      },
      onPan: (d) => d.tortillas.filter((t) => ['pan', 'flip'].includes(t.userData.st)),
      frame(d, ui, dt) {
        const h = this.h;
        if (!h) return;
        const L = Math.min(1, h.level);
        const pan = this.onPan(d);
        for (const t of pan) {
          if (h.level < 1) TM.toast(t, L * (t.userData.flipped ? 1 : 0.8));
          steamy(d.k, V(t.position.x, 0.2, t.position.z), 0.8, 0.45, dt * (0.6 + L * 1.5));
        }
        // Once they are cooked, whatever is on the pan can burn (and goes in the bin if it does).
        if (h.level >= 1) for (const t of pan) if (!this.objs.includes(t)) this.objs.push(t);
        // "Do this step for me" also flips them halfway; taking them off is still up to the cook.
        if (this.autoFlip && h.level > 0.5) for (const t of pan) if (!t.userData.flipped) this.flip(d, t);
        if (h.level < 1 && h.level > 0.35 && !this.saidFlip && pan.some((t) => !t.userData.flipped)) { this.saidFlip = true; ui.hint(d.raw.length ? 'Tap the rest on, and tap one to flip it' : 'Tap a tortilla to flip it'); }
      },
      freeSpot(d) {
        const used = d.tortillas.map((t) => t.userData.spot).filter((s) => s != null && s >= 0);
        return [0, 1, 2, 3].find((i) => !used.includes(i));
      },
      async place(d, ui) {
        const spot = this.freeSpot(d);
        if (!d.raw.length || spot == null || this.taken) return;
        const t = d.raw.pop();
        const u = t.userData;
        u.st = 'flying';
        u.spot = spot;
        const r0 = t.rotation.y;
        d.k.tween(450, (e) => { t.rotation.y = r0 * (1 - e); });
        await d.k.fly(t, PAN_SPOTS[spot], 450, 0.8);
        if (this.taken) return;
        u.st = 'pan';
        for (let i = 0; i < 3; i++) d.k.puff(V(t.position.x, 0.2, t.position.z), 0.7, 0.5);
        if (!this.h) this.cook(d, ui);
        else if (this.h.level >= 1) this.objs.push(t);
      },
      async cook(d, ui) {
        this.saidFlip = false;
        this.h = ui.heat({
          food: 'tortillas', plural: true, kind: 'burn', ruin: 'burnt', cookS: 5, goodS: 3.5, overS: 2.5, objects: this.objs, action: 'Into the basket',
          look: (x) => { for (const t of this.objs) TM.char(t, x); }
        });
        const how = await this.h.done;
        this.taken = true;
        const pan = this.onPan(d);
        if (how === 'over') { d.tortOver = true; ui.flaw('Tortillas over-toasted: they cracked when folded'); }
        if (pan.some((t) => !t.userData.flipped)) ui.flaw('Some only warmed on one side: a bit stiff');
        if (d.raw.length) ui.flaw('Some tortillas never got warmed');
        for (const t of [...pan, ...d.raw.splice(0)]) this.toWarmer(d, t);
        while (d.warm.length < 4) await wait(60);
        await wait(250);
        ui.next();
      },
      async flip(d, t, toss = 0, dir = 1) {
        const u = t.userData;
        if (u.st !== 'pan') return;
        u.st = 'flip';
        u.flipped = true;
        const y0 = 0.075;
        await d.k.tween(440 + toss * 160, (e) => {
          t.position.y = y0 + Math.sin(Math.PI * e) * (0.55 + toss * 0.6);
          t.rotation.z = Math.PI * e * dir;
        });
        t.position.y = y0;
        if (u.st === 'flip') u.st = 'pan';
      },
      async toWarmer(d, t) {
        const u = t.userData;
        u.st = 'moving';
        u.spot = -1;
        const n = d.warmed++;
        const r0 = t.rotation.z;
        d.k.tween(560, (e) => { t.rotation.z = r0 + (Math.PI * 2 - r0) * e; });
        await d.k.fly(t, V(WARM.x, 0.13 + n * 0.035, WARM.z), 560, 0.9);
        t.rotation.z = 0;
        u.st = 'warm';
        d.warm.push(t);
      },
      nearest(d, p, max = Infinity) {
        let best = null, bd = max;
        for (const t of d.tortillas) {
          if (t.userData.st !== 'pan') continue;
          const dist = flat(p, t.position) + (t.userData.flipped ? 0.5 : 0);
          if (dist < bd) { bd = dist; best = t; }
        }
        return best;
      },
      down(d, e) { this.g = { p: d.k.point(e, 0.08) }; this.flicked = false; },
      // A flick up once they are done takes them off; any other flick flips one.
      flick(d, v) {
        if (this.h && this.h.level >= 1 && v.vy < -400) { this.flicked = true; this.h.takeOff(); return; }
        const t = this.nearest(d, this.g0 ? this.g0.p : d.k.point(v.e, 0.08));
        if (!t) return;
        this.flicked = true;
        this.flip(d, t, Math.min(1, v.speed / 2500), v.vx < 0 ? -1 : 1);
      },
      up(d, e, ui) {
        const g = this.g;
        this.g = null;
        this.g0 = g;
        if (!g) return;
        after(() => {
          this.g0 = null;
          if (this.flicked) return;
          const t = this.h && this.h.level > 0.2 ? this.nearest(d, g.p, 0.8) : null;
          if (t && (!t.userData.flipped || !d.raw.length)) this.flip(d, t);
          else if (d.raw.length) this.place(d, ui);
        });
      },
      // Before the heat starts: lays all four on. Then the cook flips and takes them off.
      async skip(d, ui) {
        this.autoFlip = true;
        while (d.raw.length && !this.taken) { this.place(d, ui); await wait(130); }
      },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Cook the filling',
      hint: 'Pick what goes in the pan, as much as you like',
      async start(d, ui) {
        const { k } = d;
        this.h = null;
        this.objs = [];
        this.last = null;
        this.stirred = 0;
        this.taken = false;
        this.spilled = false;
        this.angle = 0.6;
        d.mix = [];
        d.panMats = TM.panMats();
        k.fly(d.comal, V(5.5, 0, -1.2), 600, 0.4).then(() => { d.comal.visible = false; });
        d.skillet = TM.skillet();
        d.skillet.position.copy(SKILLET);
        d.skillet.rotation.y = 0.5;
        d.mince = new THREE.Group();
        d.mince.userData.bits = new THREE.Group();
        d.mince.add(d.mince.userData.bits);
        d.skillet.add(d.mince);
        d.spoon = TM.spoon();
        d.skillet.scale.setScalar(0.001);
        k.stage.add(d.skillet);
        this.placeSpoon(d);
        d.skillet.add(d.spoon);
        this.amt = ui.amount({ label: 'In the pan', ideal: PAN_OK });
        ui.choices(FILL_CHIPS, (id) => this.add(d, id, ui));
        await pop(k, d.skillet, 1, 480);
      },
      // A handful drops into the pan. The first one starts it cooking.
      async add(d, kind, ui) {
        if (this.taken) return;
        const { k } = d;
        d.mix.push(kind);
        const n = d.mix.length;
        this.amt.set(n * HANDFUL);
        if (!this.h) this.cook(d, ui);
        const crowd = Math.min(1.3, n * HANDFUL);
        for (let i = 0; i < 16; i++) {
          const b = TM.bit(kind, d.panMats, i);
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.9;
          // A crowded pan piles up; past full, some go over the side.
          const over = crowd > 1 && Math.random() < (crowd - 1) * 0.8;
          const to = over ? V(Math.cos(a) * 1.35, -0.1, Math.sin(a) * 1.35) : V(Math.cos(a) * r, 0.08 + Math.random() * 0.1 + crowd * 0.12 * Math.random(), Math.sin(a) * r);
          b.position.set(to.x * 0.3, 1.4, to.z * 0.3);
          d.mince.userData.bits.add(b);
          k.fly(b, to, 380 + Math.random() * 200, 0.3);
          if (over) { this.spilled = true; d.k.tween(400, () => {}).then(() => { k.stage.attach(b); b.position.y = 0.04; }); }
        }
        ui.hint(n * HANDFUL > PAN_OK[1] ? 'That is a full pan. Stir, and take it off when it is done' : 'Add more, or stir in circles');
      },
      async cook(d, ui) {
        this.h = ui.heat({
          food: 'filling', kind: 'burn', ruin: 'burnt', cookS: 6, goodS: 3.5, overS: 2.5, objects: this.objs, action: 'Take it off the heat',
          look: (x) => { TM.charMats(d.panMats, x); d.fillChar = x; }
        });
        d.k.tickers.add(this.tick = (dt) => {
          const h = this.h;
          if (h.level < 1) { TM.cookMats(d.panMats, Math.min(1, h.level)); for (const b of d.mince.userData.bits.children) b.scale.setScalar(b.userData.big * (1 - 0.3 * Math.min(1, h.level))); }
          else if (!this.objs.length) this.objs.push(d.mince);
          steamy(d.k, V(SKILLET.x, 0.4, SKILLET.z), 1.4, 0.6, dt * (1 + Math.min(1, h.level) * 4));
        });
        const how = await this.h.done;
        this.taken = true;
        d.k.tickers.delete(this.tick);
        ui.choicesDone();
        d.fillChar = how === 'over' ? 0.35 : 0;
        if (how === 'over') ui.flaw('Filling a bit charred');
        if (this.spilled) ui.flaw('Pan too full: some went over the side');
        else if (this.amt.verdict() === 'much') ui.flaw('Pan too full: it stewed instead of browning');
        if (this.stirred < Math.PI * 2) ui.flaw('Hardly stirred: cooked unevenly');
        this.amt.done();
        for (let i = 0; i < 6; i++) d.k.puff(V(SKILLET.x, 0.5, SKILLET.z), 1.4, 0.8);
        await wait(300);
        ui.next();
      },
      placeSpoon(d) {
        const a = this.angle - d.skillet.rotation.y;
        d.spoon.position.set(Math.cos(a) * 0.5, 0.16, Math.sin(a) * 0.5);
        d.spoon.rotation.y = -a;
      },
      angleAt(d, e) { const p = d.k.point(e, 0.3); return Math.atan2(p.z - SKILLET.z, p.x - SKILLET.x); },
      down(d, e) { this.last = this.angleAt(d, e); },
      move(d, e) {
        if (this.last == null || this.taken) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        if (this.h) this.stirred += Math.abs(da);
        d.mince.userData.bits.rotation.y -= da * 0.8;
        this.angle += da;
        this.placeSpoon(d);
      },
      up() { this.last = null; },
      flick(d, v) { if (this.h && this.h.level >= 1 && v.vy < -500) this.h.takeOff(); },
      // Before the heat starts: beef, onion and peppers go in, and it gets a good stir as it cooks.
      async skip(d, ui) {
        if (this.h) return;
        for (const kind of ['beef', 'beef', 'onion', 'peppers']) { this.add(d, kind, ui); await wait(150); }
        this.stirred = Math.PI * 4;
      },
      end(d) { d.k.tickers.delete(this.tick); this.last = null; }
    },
    {
      title: 'Spoon it in',
      hint: 'Tap a tortilla to spoon filling on. Swipe up when they are full',
      async start(d, ui) {
        const { k } = d;
        this.drag = null;
        this.done = false;
        this.ready = false;
        this.amt = ui.amount({ label: 'Filling', ideal: SPOON_OK });
        k.fly(d.skillet, SKILLET_FRONT, 600, 0.3);
        k.tween(600, (e) => d.skillet.scale.setScalar(1 - 0.38 * e));
        k.fly(d.warmer, V(5.5, 0, WARM.z), 700, 0.4).then(() => { d.warmer.visible = false; });
        // The warm tortillas are laid out in a row, each with its (empty) filling.
        await Promise.all(d.warm.map(async (t, i) => {
          await wait(i * 90);
          t.userData.slot = i;
          const f = TM.filling(d.mix, d.fillChar);
          TM.setFill(f, 0, 0);
          t.add(f);
          t.userData.filled = f;
          t.userData.fill = 0;
          d.tacos[i] = t;
          k.tween(500, (e) => t.scale.setScalar(1 - 0.25 * e));
          await k.fly(t, FLAT[i], 500, 0.5);
        }));
        this.ready = true;
      },
      nearest(d, e) {
        const p = d.k.point(e, 0.05);
        let best = null, bd = 0.7;
        for (const t of d.tacos) { const dist = flat(p, t.position); if (dist < bd) { bd = dist; best = t; } }
        return best;
      },
      async spoon(d, t, ui) {
        const { k } = d;
        const u = t.userData;
        u.fill += SPOONFUL;
        this.amt.set(u.fill);
        const s = d.spoon;
        k.tween(260, (e) => { s.position.y = 0.16 + Math.sin(Math.PI * e) * 0.25; });
        const bits = d.mince.userData.bits.children.filter((b) => b.visible);
        bits.slice(0, 6).forEach((b) => { b.visible = false; });
        const blob = TM.filling(d.mix, d.fillChar);
        TM.setFill(blob, 0.3, 0);
        blob.position.set(SKILLET_FRONT.x, 0.55, SKILLET_FRONT.z);
        k.stage.add(blob);
        await k.fly(blob, t.position.clone(), 380, 0.9);
        k.stage.remove(blob);
        TM.setFill(u.filled, u.fill, 0);
        // Past the edge, it starts running off the tortilla.
        if (u.fill > SPILL && !u.over) { u.over = true; k.puff(V(t.position.x, 0.3, t.position.z), 0.4, 0.35); }
        d.k.puff(V(t.position.x, 0.25, t.position.z), 0.3, 0.3);
      },
      finish(d, ui) {
        if (this.done || !this.ready) return;
        if (!d.tacos.some((t) => t.userData.fill > 0)) { ui.hint('Spoon some filling on first'); return; }
        this.done = true;
        const empty = d.tacos.filter((t) => !t.userData.fill).length;
        if (empty) ui.flaw(empty === 1 ? 'One taco is empty' : 'Some tacos are empty');
        else if (d.tacos.some((t) => t.userData.fill < SPOON_OK[0])) ui.flaw('A bit stingy on filling');
        ui.next();
      },
      down(d, e) { this.drag = { y: e.clientY, x: e.clientX, used: false }; },
      move(d, e, ui) { if (this.drag && !this.drag.used && this.drag.y - e.clientY > 60) { this.drag.used = true; this.finish(d, ui); } },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g || g.used || !this.ready || this.done) return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 16) return;
        const t = this.nearest(d, e);
        if (t) this.spoon(d, t, ui);
      },
      flick(d, v, ui) { if (v.vy < -400) this.finish(d, ui); },
      async skip(d, ui) {
        while (!this.ready) await wait(60);
        for (const t of d.tacos) while (t.userData.fill < 0.5) { this.spoon(d, t, ui); await wait(120); }
        await wait(500);
        this.finish(d, ui);
      }
    },
    {
      title: 'Fold the shells',
      hint: 'Pinch two fingers to fold it, or tap',
      async start(d) {
        const { k } = d;
        d.folded = 0;
        this.landed = 0;
        this.g = null;
        this.cur = null;
        this.two = false;
        this.broken = false;
        k.fly(d.skillet, V(-5.5, 0, SKILLET_FRONT.z), 600, 0.3).then(() => { d.skillet.visible = false; });
        d.holder = TM.holder();
        d.holder.position.copy(HOLDER);
        d.holder.scale.setScalar(0.001);
        k.stage.add(d.holder);
        await pop(k, d.holder, 1, 500);
        this.lift(d);
      },
      // The next tortilla floats up above its slot, waiting to be pinched into a shell.
      async lift(d) {
        if (d.folded >= 4 || this.cur || this.broken) return;
        const t = d.tacos[d.folded++];
        t.userData.f = 0;
        this.cur = t;
        t.userData.lifting = true;
        d.k.tween(520, (e) => t.scale.setScalar(0.75 + 0.25 * e));
        await d.k.fly(t, slotPos(t.userData.slot).add(V(0, 0.55, 0.15)), 520, 0.6);
        t.userData.lifting = false;
      },
      shape(t, f) {
        TM.fold(t, f);
        TM.setFill(t.userData.filled, t.userData.fill, f);
      },
      // Bits fall out of the shell onto the holder.
      spill(d, t, n) {
        const out = [];
        for (let i = 0; i < n; i++) {
          const b = TM.bit(d.mix[i % d.mix.length], d.panMats, i);
          b.position.copy(t.position).add(V(0, 0.4, 0));
          d.k.stage.add(b);
          out.push(b);
          const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.5;
          d.k.fly(b, V(t.position.x + Math.cos(a) * r, 0.13, t.position.z + Math.sin(a) * r * 0.6), 380 + Math.random() * 200, 0.5);
        }
        return out;
      },
      async land(d, t, ui) {
        if (t.userData.landing || this.broken) return;
        t.userData.landing = true;
        if (this.cur === t) this.cur = null;
        while (t.userData.lifting) await wait(30);
        const u = t.userData;
        const f0 = u.f;
        // Far too full: it tears open as it folds.
        if (u.fill > SPLIT) {
          this.broken = true;
          await d.k.tween(300, (e) => this.shape(t, f0 + (0.75 - f0) * e));
          const out = this.spill(d, t, 22);
          for (let i = 0; i < 4; i++) d.k.puff(V(t.position.x, 0.6, t.position.z), 0.6, 0.5);
          await d.k.tween(350, (e) => this.shape(t, 0.75 - 0.5 * e), ease.out);
          ui.ruin({ title: 'The taco split open', hint: 'Too much filling to fold. Throw it in the bin and start again', objects: [...d.tacos, ...out] });
          return;
        }
        d.k.tween(420, (e) => this.shape(t, f0 + (1 - f0) * e), ease.back);
        await d.k.fly(t, slotPos(u.slot), 420, 0.2);
        this.shape(t, 1);
        d.k.puff(V(t.position.x, 0.5, t.position.z), 0.4, 0.4);
        // Over-toasted tortillas crack, and crumbs fall off.
        if (d.tortOver) for (let i = 0; i < 6; i++) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.015, 0.04), t.userData.mat);
          c.position.copy(t.position).add(V((Math.random() - 0.5) * 0.3, 0.5, (Math.random() - 0.5) * 0.8));
          d.k.stage.add(c);
          d.k.fly(c, V(c.position.x + (Math.random() - 0.5) * 0.5, 0.12, c.position.z + 0.3), 400, 0.2);
        }
        if (u.fill > SPILL) {
          // Overfilled: some filling falls out, the rest stays put.
          this.spill(d, t, 10);
          ui.flaw('Overfilled: filling spilled out when folded');
          TM.setFill(u.filled, 1.0, 1);
        } else if (u.fill > SPOON_OK[1]) {
          u.drips = true;
          ui.flaw('Very full: they drip when you eat them');
        }
        this.landed++;
        if (this.landed === 4) ui.next();
        else this.lift(d);
      },
      twoDown() { this.two = true; this.spent = false; },
      twoUp() { this.two = false; },
      pinch(d, ratio, ui) {
        const t = this.cur;
        if (!t || this.spent || t.userData.lifting || t.userData.landing) return;
        if (ratio < 1) t.userData.f = Math.min(1, t.userData.f + (1 - ratio) * 1.6);
        this.shape(t, t.userData.f);
        if (t.userData.f >= 0.85) { this.spent = true; this.land(d, t, ui); }
      },
      down(d, e) { this.g = { x: e.clientX, y: e.clientY }; },
      up(d, e, ui) {
        if (!this.g) return;
        this.g = null;
        after(() => { if (!this.two && this.cur) this.land(d, this.cur, ui); });
      },
      async skip(d, ui) {
        while (this.landed < 4 && !this.broken) {
          if (this.cur) await this.land(d, this.cur, ui);
          else await wait(60);
        }
      }
    },
    {
      title: 'Add the toppings',
      hint: 'Pick toppings below, as many as you like. Tap the lime when done',
      async start(d, ui) {
        const { k } = d;
        this.g = null;
        this.done = false;
        this.fell = false;
        this.pick = null;
        this.amt = ui.amount({ label: 'Toppings', ideal: TOP_OK });
        for (const t of d.tacos) { t.userData.toppings = 0; t.userData.tops = []; }
        d.lime = TM.limeWedge();
        d.lime.position.copy(LIME);
        d.lime.rotation.y = -0.4;
        d.lime.scale.setScalar(0.001);
        k.stage.add(d.lime);
        ui.choices(TOP_CHIPS, (id) => { this.pick = id; for (const t of d.tacos) this.pinch(d, t, id, 3, ui); });
        await pop(k, d.lime, 1.5, 450);
      },
      meter() {
        const avg = this.d.tacos.reduce((s, t) => s + t.userData.toppings, 0) / 4;
        this.amt.set(avg / TOP_PIECES);
      },
      // A few pieces fall into a taco. Piled past the top, they tumble off onto the holder.
      pinch(d, t, kind, n, ui) {
        this.d = d;
        const u = t.userData;
        for (let j = 0; j < n; j++) {
          const m = u.toppings++;
          const p = TM.topping(kind);
          p.position.set(t.position.x + (Math.random() - 0.5) * 0.3, 1.3 + Math.random() * 0.3, t.position.z + (Math.random() - 0.5) * 0.4);
          d.k.stage.add(p);
          const high = m / TOP_PIECES;
          const falls = high > TOP_FALL && Math.random() < 0.6;
          if (falls) {
            this.fell = true;
            d.k.fly(p, V(t.position.x + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.2), 0.14, t.position.z + (Math.random() - 0.5) * 0.9), 420 + Math.random() * 120, 0.05, easeIn);
          } else {
            const local = topSpot(m, Math.min(0.25, Math.max(0, high - 0.6) * 0.25) + Math.max(0, u.fill - 0.6) * 0.08);
            d.k.fly(p, t.position.clone().add(local), 320 + Math.random() * 120, 0.05, easeIn).then(() => t.attach(p));
            u.tops.push(kind);
          }
        }
        this.meter();
      },
      finish(d, ui) {
        if (this.done) return;
        this.done = true;
        ui.choicesDone();
        const v = this.amt.verdict();
        if (this.fell) ui.flaw('Piled too high: toppings fell off');
        else if (v === 'little') ui.flaw('Not many toppings: a bit plain');
        ui.next();
      },
      nearestX(d, p) {
        let best = null, bd = 0.7;
        if (Math.abs(p.z - HOLDER.z) > 1.3) return null;
        for (const t of d.tacos) { const dist = Math.abs(p.x - t.position.x); if (dist < bd) { bd = dist; best = t; } }
        return best;
      },
      down(d, e) { this.g = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; },
      // Dragging across the tacos sprinkles the last picked topping.
      move(d, e, ui) {
        const g = this.g;
        if (!g) return;
        if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 10) g.moved = true;
        if (!this.pick || Math.hypot(e.clientX - g.x, e.clientY - g.y) < 14) return;
        g.x = e.clientX; g.y = e.clientY;
        const t = this.nearestX(d, d.k.point(e, 0.4));
        if (t) this.pinch(d, t, this.pick, 1, ui);
      },
      up(d, e, ui) {
        const g = this.g;
        this.g = null;
        if (!g || g.moved) return;
        const p = d.k.point(e, 0.2);
        if (flat(p, LIME) < 0.7) return this.finish(d, ui);
        const t = this.nearestX(d, d.k.point(e, 0.4));
        if (t && this.pick) this.pinch(d, t, this.pick, 2, ui);
      },
      shake(d, strength, ui) { if (this.pick) for (const t of d.tacos) this.pinch(d, t, this.pick, Math.max(1, Math.round(strength)), ui); },
      async skip(d, ui) {
        if (this.done) return;
        for (const kind of ['lettuce', 'cheese', 'tomato']) { for (const t of d.tacos) this.pinch(d, t, kind, 3, ui); await wait(250); }
        await wait(500);
        this.finish(d, ui);
      }
    },
    {
      title: 'Squeeze the lime',
      hint: 'Press and hold, or twist two fingers, to squeeze. Tap when it is enough',
      async start(d, ui) {
        const { k } = d;
        this.held = false;
        this.p = 0;
        this.lift = 0;
        this.drip = 0;
        this.finished = false;
        this.ready = false;
        this.spin = 0;
        this.two = false;
        this.twistAt = 0;
        this.tick = null;
        this.amt = ui.amount({ label: 'Lime', ideal: LIME_OK });
        this.ready = true;
        k.tickers.add(this.tick = (dt) => this.squeeze(d, dt));
      },
      // Held: the lime rises over the row and moves back and forth along it, dripping.
      squeeze(d, dt) {
        const twisting = performance.now() - this.twistAt < 600;
        const on = (this.held && performance.now() - this.downAt > 150) || twisting;
        this.lift += ((on ? 1 : 0) - this.lift) * Math.min(1, dt * 6);
        const sweep = (this.p / 0.5) % 2;
        const x = -1.5 + 3.0 * (sweep < 1 ? sweep : 2 - sweep);
        const over = V(x, 1.35, HOLDER.z + 0.05);
        d.lime.position.lerpVectors(LIME, over, this.lift);
        d.lime.rotation.x = -0.6 * this.lift;
        d.lime.rotation.y = -0.4 + this.spin;
        const pinch = on && this.lift > 0.7 ? 0.82 + Math.sin(performance.now() / 90) * 0.05 : 1;
        d.lime.scale.set(1.5, 1.5 * pinch, 1.5);
        if (this.finished) return;
        if (this.held && on && this.lift > 0.8) this.p += dt / 3;
        if (on && this.lift > 0.8) {
          this.amt.set(this.p);
          this.drip += dt;
          if (this.drip > 0.07) { this.drip = 0; this.dropFrom(d, d.lime.position); }
        }
        // Too much juice pools in the holder.
        if (this.p > LIME_OK[1]) {
          if (!d.juice) {
            d.juice = TM.pool();
            d.juice.position.set(HOLDER.x, 0.105, HOLDER.z + 0.25);
            d.juice.scale.set(0.001, 1, 0.001);
            d.k.stage.add(d.juice);
          }
          const s = Math.min(1.8, (this.p - LIME_OK[1]) * 4);
          d.juice.scale.set(s, 1, s * 0.3);
        }
      },
      async dropFrom(d, at) {
        const dr = TM.drop();
        dr.position.set(at.x + (Math.random() - 0.5) * 0.2, at.y - 0.15, at.z + (Math.random() - 0.5) * 0.3);
        d.k.stage.add(dr);
        const to = V(dr.position.x, 0.42, dr.position.z);
        await d.k.fly(dr, to, 260, 0, easeIn);
        await d.k.tween(200, (e) => { dr.scale.set(1 + e, Math.max(0.05, 1.4 * (1 - e)), 1 + e); dr.material.opacity = 0.85 * (1 - e); });
        d.k.stage.remove(dr);
        dr.geometry.dispose();
      },
      async finish(d, ui) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        if (this.amt.verdict() === 'much') ui.flaw('Too much lime: a bit sour');
        this.amt.done();
        await wait(350);
        d.k.tickers.delete(this.tick);
        d.lime.scale.setScalar(1.5);
        await d.k.fly(d.lime, LIME, 450, 0.4);
        d.lime.rotation.set(0, -0.4, 0);
        ui.next();
      },
      twist(d, da) {
        if (!this.ready || this.finished) return;
        this.twistAt = performance.now();
        this.spin += da;
        this.p += Math.abs(da) / (Math.PI * 3) * Math.max(0.3, this.lift);
        this.amt.set(this.p);
      },
      twoDown() { this.held = false; this.two = true; this.twisted = true; },
      twoUp() { this.two = false; },
      down() { if (this.ready && !this.two) { this.held = true; this.downAt = performance.now(); this.pressFrom = this.p; this.twisted = false; } },
      // A press that squeezed nothing is a tap: that's enough.
      up(d, e, ui) {
        this.held = false;
        if (!this.twisted && this.pressFrom != null && this.p - this.pressFrom < 0.005) after(() => { if (!this.two && !this.twisted) this.finish(d, ui); });
      },
      async skip(d, ui) {
        while (!this.ready) await wait(50);
        this.held = true;
        this.downAt = 0;
        while (this.p < 0.5 && !this.finished) await wait(30);
        this.held = false;
        this.finish(d, ui);
      },
      end(d) { this.held = false; if (this.tick) d.k.tickers.delete(this.tick); }
    }
  ],

  // The table once cooking is done: the lime goes onto a little plate with another wedge.
  async serve(d) {
    const { k } = d;
    d.plate = TM.smallPlate();
    d.plate.position.set(LIME.x, 0, LIME.z);
    d.plate.scale.setScalar(0.001);
    k.stage.add(d.plate);
    pop(k, d.plate, 1, 420);
    k.fly(d.lime, V(LIME.x - 0.12, 0.08, LIME.z - 0.1), 400, 0.5);
    k.tween(400, (e) => d.lime.scale.setScalar(1.5 - 0.5 * e));
    d.lime2 = TM.limeWedge();
    d.lime2.position.set(LIME.x + 0.14, 0.08, LIME.z + 0.16);
    d.lime2.rotation.y = 0.5;
    d.lime2.scale.setScalar(0.001);
    k.stage.add(d.lime2);
    await pop(k, d.lime2, 1, 400);
    for (const t of d.tacos) t.add(TM.hitBox());
    this.steam(d);
  },

  steam(d) {
    d.ticker = (dt) => {
      const live = this.eatables(d);
      if (live.length && Math.random() < dt * 2.5) {
        const t = live[Math.floor(Math.random() * live.length)];
        d.k.puff(V(t.position.x, 0.7, t.position.z), 0.4, 0.55);
      }
    };
    d.k.tickers.add(d.ticker);
  },

  // Four finished tacos standing in the holder, with lime on the side.
  setupServed(k) {
    const d = { k, tortillas: [], raw: [], warm: [], tacos: [] };
    d.holder = TM.holder();
    d.holder.position.copy(HOLDER);
    k.stage.add(d.holder);
    for (let i = 0; i < 4; i++) {
      const t = newTaco(k, i);
      dress(t, k);
      t.position.copy(slotPos(i));
      k.stage.add(t);
      d.tacos.push(t);
    }
    d.plate = TM.smallPlate();
    d.plate.position.set(LIME.x, 0, LIME.z);
    d.lime = TM.limeWedge();
    d.lime.position.set(LIME.x - 0.12, 0.08, LIME.z - 0.1);
    d.lime.rotation.y = -0.4;
    d.lime2 = TM.limeWedge();
    d.lime2.position.set(LIME.x + 0.14, 0.08, LIME.z + 0.16);
    d.lime2.rotation.y = 0.5;
    k.stage.add(d.plate, d.lime, d.lime2);
    return d;
  },

  // A kraft box comes down over the holder and twine ties round it.
  async wrap(d, instant = false) {
    if (d.ticker) d.k.tickers.delete(d.ticker);
    d.box = d.box || TM.giftBox();
    d.twine = d.twine || TM.twine();
    d.box.visible = d.twine.visible = true;
    d.twine.position.copy(HOLDER);
    d.k.stage.add(d.box, d.twine);
    if (instant) {
      d.box.position.copy(HOLDER);
      d.twine.scale.setScalar(1);
      return;
    }
    d.box.position.set(HOLDER.x, 3.2, HOLDER.z);
    d.twine.scale.setScalar(0.001);
    await d.k.fly(d.box, HOLDER, 650, 0, ease.out);
    await d.k.tween(160, (e) => d.box.scale.set(1 + 0.03 * Math.sin(Math.PI * e), 1 - 0.05 * Math.sin(Math.PI * e), 1 + 0.03 * Math.sin(Math.PI * e)));
    await d.k.tween(520, (e) => d.twine.scale.set(Math.max(0.001, e), Math.max(0.001, e), Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    await d.k.tween(380, (e) => d.twine.scale.setScalar(Math.max(0.001, 1 - e)));
    d.twine.visible = false;
    await d.k.fly(d.box, V(HOLDER.x + 0.6, 1.6, HOLDER.z - 0.4), 380, 0, ease.out);
    for (const t of d.tacos) d.k.puff(V(t.position.x, 0.6, t.position.z), 0.4, 0.7);
    await d.k.fly(d.box, V(6, 0.6, -2), 520, 0.6);
    d.box.visible = false;
    this.steam(d);
  },

  // The menu picture: one taco, close up.
  photo(d) { return d.tacos[1]; },

  eatables(d) { return d.tacos.filter((t) => t.visible && !t.userData.eaten); },

  // Picked up by hand and eaten in two bites: the first takes the front end off.
  async bite(d, t) {
    const { k } = d;
    const u = t.userData;
    u.bites = (u.bites || 0) + 1;
    const home = t.position.clone();
    const mouth = k.camera.position.clone().lerp(V(0, 1, 1.2), 0.72);
    k.tween(320, (e) => { t.rotation.x = -0.35 * e; });
    await k.fly(t, V(home.x, 0.9, home.z + 0.3), 320, 0.1);
    await k.fly(t, mouth, 380, 0.2, easeIn);
    // Very full ones drip down your hand.
    if (u.drips) {
      for (let i = 0; i < 4; i++) {
        const b = TM.bit(d.mix[i % d.mix.length], d.panMats, i);
        b.position.copy(mouth).add(V((Math.random() - 0.5) * 0.3, -0.25, -0.2));
        k.stage.add(b);
        k.fly(b, V(home.x + (Math.random() - 0.5) * 0.6, 0.12, home.z + 0.5 + Math.random() * 0.4), 450, 0);
      }
    }
    if (u.bites >= 2) {
      u.eaten = true;
      t.visible = false;
      return;
    }
    t.scale.z = 0.6;
    t.position.copy(mouth);
    k.puff(mouth.clone().add(V(0, -0.3, -0.4)), 0.3, 0.35);
    k.tween(420, (e) => { t.rotation.x = -0.35 * (1 - e); });
    await k.fly(t, V(home.x, home.y, home.z - 0.24), 420, 0.4);
  }
};
