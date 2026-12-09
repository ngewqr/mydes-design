// Tacos: warm the tortillas on a hot pan (flick to flip), cook the mince (stir), pinch the shells
// into a stand, spoon in the filling, shake on the toppings, twist a lime over them. Every rich
// gesture also has a plain one (tap, drag, press and hold), and a skip that animates the step.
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
const WARM_BACK = V(1.4, 0, -1.65);
const SKILLET = V(0, 0, -0.45);
const SKILLET_BACK = V(-1.25, 0, -1.7);
const HOLDER = V(0, 0, 0.75);
const BOWLS = { lettuce: V(-1.65, 0, -1.5), cheese: V(-0.55, 0, -1.5), tomato: V(0.55, 0, -1.5), avocado: V(1.65, 0, -1.5) };
const LIME = V(1.45, 0, 2.0);
const SPINE = 0.1; // the slab top of the holder, where each shell's spine rests

const slotPos = (i) => V(HOLDER.x + TM.SLOT_X[i], SPINE, HOLDER.z);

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
      hint: 'Tap to lay one on the pan',
      start(d, ui) {
        this.fast = false;
        this.done = false;
        this.g = null;
        this.said = this.hint;
        d.warmed = 0;
        d.k.tickers.add(this.tick = (dt) => this.heat(d, ui, dt));
      },
      say(ui, text) { if (text !== this.said) { this.said = text; ui.hint(text); } },
      heat(d, ui, dt) {
        let prog = 0, ready = false, onPan = false;
        for (const t of d.tortillas) {
          const u = t.userData;
          if (u.st === 'pan') {
            u.h0 = Math.min(1, u.h0 + dt * (this.fast ? 2.2 : 0.75));
            if (u.h0 >= 1) u.st = 'ready';
          } else if (u.st === 'pan2') {
            u.h1 = Math.min(1, u.h1 + dt * (this.fast ? 2.4 : 0.95));
            if (u.h1 >= 1) this.toWarmer(d, t, ui);
          }
          if (u.st === 'ready') { ready = true; if (this.fast) this.flip(d, t); }
          if (['pan', 'ready', 'flip', 'pan2'].includes(u.st)) {
            onPan = true;
            TM.toast(t, (u.h0 + u.h1) / 2);
            steamy(d.k, V(t.position.x, 0.2, t.position.z), 0.8, 0.45, dt * (u.st === 'ready' ? 3 : 1.2));
            if (u.st === 'ready') t.position.y = 0.075 + Math.abs(Math.sin(performance.now() / 160)) * 0.025;
          }
          prog += u.st === 'warm' ? 1 : ((u.h0 + u.h1) / 2) * 0.95;
        }
        ui.progress(prog / 4);
        if (ready) this.say(ui, 'Spots! Flick it to flip it over');
        else if (d.raw.length) this.say(ui, onPan ? 'Tap to lay another one on' : 'Tap to lay one on the pan');
        else this.say(ui, 'Let them warm through');
      },
      freeSpot(d) {
        const used = d.tortillas.map((t) => t.userData.spot).filter((s) => s != null && s >= 0);
        return [0, 1, 2, 3].find((i) => !used.includes(i));
      },
      async place(d) {
        const spot = this.freeSpot(d);
        if (!d.raw.length || spot == null) return;
        const t = d.raw.pop();
        const u = t.userData;
        u.st = 'flying';
        u.spot = spot;
        const r0 = t.rotation.y;
        d.k.tween(450, (e) => { t.rotation.y = r0 * (1 - e); });
        await d.k.fly(t, PAN_SPOTS[spot], 450, 0.8);
        u.st = 'pan';
        for (let i = 0; i < 3; i++) d.k.puff(V(t.position.x, 0.2, t.position.z), 0.7, 0.5);
      },
      // A flick tosses it higher, turning the way the finger went.
      async flip(d, t, toss = 0, dir = 1) {
        const u = t.userData;
        u.st = 'flip';
        const y0 = 0.075;
        await d.k.tween(440 + toss * 160, (e) => {
          t.position.y = y0 + Math.sin(Math.PI * e) * (0.55 + toss * 0.6);
          t.rotation.z = Math.PI * e * dir;
        });
        t.position.y = y0;
        u.st = 'pan2';
      },
      async toWarmer(d, t, ui) {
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
        if (d.warm.length === 4 && !this.done) {
          this.done = true;
          ui.progress(1);
          ui.next();
        }
      },
      nearestReady(d, p, max = Infinity) {
        let best = null, bd = max;
        for (const t of d.tortillas) {
          if (t.userData.st !== 'ready') continue;
          const dist = flat(p, t.position);
          if (dist < bd) { bd = dist; best = t; }
        }
        return best;
      },
      down(d, e) { this.g = { x: e.clientX, y: e.clientY, p: d.k.point(e, 0.08) }; this.flicked = false; },
      // Flick: the main way to flip. A tap or a slow swipe on a spotty one flips it too.
      flick(d, v) {
        const p = this.g0 ? this.g0.p : d.k.point(v.e, 0.08);
        const t = this.nearestReady(d, p);
        if (!t) return;
        this.flicked = true;
        this.flip(d, t, Math.min(1, v.speed / 2500), v.vx < 0 ? -1 : 1);
      },
      up(d, e) {
        const g = this.g;
        this.g = null;
        this.g0 = g;
        if (!g) return;
        after(() => {
          this.g0 = null;
          if (this.flicked) return;
          const t = this.nearestReady(d, g.p, 0.8);
          if (t) this.flip(d, t);
          else if (d.raw.length) this.place(d);
          else { const any = this.nearestReady(d, g.p); if (any) this.flip(d, any); }
        });
      },
      async skip(d) {
        this.fast = true;
        while (d.raw.length) { this.place(d); await wait(130); }
      },
      end(d) { d.k.tickers.delete(this.tick); }
    },
    {
      title: 'Cook the filling',
      hint: 'Stir in circles',
      async start(d) {
        const { k } = d;
        d.stir = 0;
        this.last = null;
        this.cooked = false;
        k.fly(d.comal, V(5.5, 0, -1.2), 600, 0.4).then(() => { d.comal.visible = false; });
        d.skillet = TM.skillet();
        d.skillet.position.copy(SKILLET);
        d.skillet.rotation.y = 0.5;
        d.mince = TM.mince();
        d.skillet.add(d.mince);
        d.spoon = TM.spoon();
        d.skillet.scale.setScalar(0.001);
        k.stage.add(d.skillet);
        this.angle = 0.6;
        this.placeSpoon(d);
        d.skillet.add(d.spoon);
        await pop(k, d.skillet, 1, 480);
      },
      // The spoon rides round the pan with your finger, its handle leaning out.
      placeSpoon(d) {
        const a = this.angle - d.skillet.rotation.y;
        d.spoon.position.set(Math.cos(a) * 0.5, 0.16, Math.sin(a) * 0.5);
        d.spoon.rotation.y = -a;
      },
      angleAt(d, e) { const p = d.k.point(e, 0.3); return Math.atan2(p.z - SKILLET.z, p.x - SKILLET.x); },
      apply(d, ui, da) {
        const t = Math.min(1, d.stir);
        ui.progress(t);
        TM.cookMince(d.mince, t);
        d.mince.userData.bits.rotation.y -= da * 0.8;
        this.angle += da;
        this.placeSpoon(d);
        steamy(d.k, V(SKILLET.x, 0.4, SKILLET.z), 1.4, 0.6, 0.12 + t * 0.3);
        if (t >= 1 && !this.cooked) {
          this.cooked = true;
          for (let i = 0; i < 8; i++) d.k.puff(V(SKILLET.x, 0.5, SKILLET.z), 1.5, 0.9);
          ui.next();
        }
      },
      down(d, e) { this.last = this.angleAt(d, e); },
      move(d, e, ui) {
        if (this.last == null || this.cooked) return;
        const a = this.angleAt(d, e);
        let da = a - this.last;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        this.last = a;
        d.stir += Math.abs(da) / (Math.PI * 2 * 2.5);
        this.apply(d, ui, da);
      },
      up() { this.last = null; },
      async skip(d, ui) {
        const from = d.stir;
        let prev = 0;
        await d.k.tween(1100, (e) => {
          d.stir = from + (1 - from) * e;
          this.apply(d, ui, (e - prev) * Math.PI * 4);
          prev = e;
        });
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
        k.fly(d.skillet, SKILLET_BACK, 600, 0.3);
        k.tween(600, (e) => d.skillet.scale.setScalar(1 - 0.38 * e));
        k.fly(d.warmer, WARM_BACK, 600, 0.3);
        d.warm.forEach((t, i) => k.fly(t, V(WARM_BACK.x, 0.13 + i * 0.035, WARM_BACK.z), 600, 0.3));
        d.holder = TM.holder();
        d.holder.position.copy(HOLDER);
        d.holder.scale.setScalar(0.001);
        k.stage.add(d.holder);
        await pop(k, d.holder, 1, 500);
        this.lift(d);
      },
      // The next tortilla floats flat above its slot, waiting to be pinched into a shell.
      async lift(d) {
        if (d.folded >= 4 || this.cur) return;
        const i = d.folded++;
        const t = d.warm.pop();
        t.userData.slot = i;
        t.userData.f = 0;
        d.tacos[i] = t;
        this.cur = t;
        t.userData.lifting = true;
        await d.k.fly(t, slotPos(i).add(V(0, 0.55, 0.15)), 520, 0.6);
        t.userData.lifting = false;
      },
      // Fold the waiting one the rest of the way and set it down in its slot.
      async land(d, t, ui) {
        if (t.userData.landing) return;
        t.userData.landing = true;
        if (this.cur === t) this.cur = null;
        while (t.userData.lifting) await wait(30);
        const f0 = t.userData.f;
        d.k.tween(420, (e) => TM.fold(t, f0 + (1 - f0) * e), ease.back);
        await d.k.fly(t, slotPos(t.userData.slot), 420, 0.2);
        TM.fold(t, 1);
        d.k.puff(V(t.position.x, 0.5, t.position.z), 0.4, 0.4);
        this.landed++;
        ui.progress(this.landed / 4);
        if (this.landed === 4) ui.next();
        else this.lift(d);
      },
      // One pinch folds one shell: a pinch that is still going after a shell lands does not
      // carry on into the next tortilla.
      twoDown() { this.two = true; this.spent = false; },
      twoUp() { this.two = false; },
      // Fingers closing fold it; once it is nearly shut it drops into the stand.
      pinch(d, ratio, ui) {
        const t = this.cur;
        if (!t || this.spent || t.userData.lifting || t.userData.landing) return;
        if (ratio < 1) t.userData.f = Math.min(1, t.userData.f + (1 - ratio) * 1.6);
        TM.fold(t, t.userData.f);
        ui.progress((this.landed + t.userData.f * 0.9) / 4);
        if (t.userData.f >= 0.85) { this.spent = true; this.land(d, t, ui); }
      },
      down(d, e) { this.g = { x: e.clientX, y: e.clientY }; },
      up(d, e, ui) {
        if (!this.g) return;
        this.g = null;
        // A second finger landing also lifts the first: only a real tap folds by itself.
        after(() => { if (!this.two && this.cur) this.land(d, this.cur, ui); });
      },
      async skip(d, ui) {
        while (this.landed < 4) {
          if (this.cur) await this.land(d, this.cur, ui);
          else await wait(60);
        }
      }
    },
    {
      title: 'Spoon it in',
      hint: 'Tap each taco',
      start(d) { this.filled = 0; },
      nearest(d, e, list, max = 1.3) {
        const p = d.k.point(e, 0.3);
        let best = null, bd = max;
        for (const t of list) { const dist = flat(p, t.position); if (dist < bd) { bd = dist; best = t; } }
        return best;
      },
      async fill(d, t, ui) {
        t.userData.filling = true;
        const f = TM.filling();
        const from = d.skillet.position;
        f.position.set(from.x, 0.55, from.z);
        f.scale.setScalar(0.5);
        d.k.stage.add(f);
        // The spoon dips into the pan and the pan gets a little emptier.
        const s = d.spoon;
        d.k.tween(260, (e) => { s.position.y = 0.16 + Math.sin(Math.PI * e) * 0.25; });
        const bits = d.mince.userData.bits.children.filter((b) => b.visible);
        bits.slice(0, Math.ceil(bits.length / (5 - this.filled))).forEach((b, j) => { if (j % 2 === 0 || this.filled === 3) b.visible = false; });
        d.k.tween(460, (e) => f.scale.setScalar(0.5 + 0.5 * e), ease.back);
        await d.k.fly(f, V(t.position.x, t.position.y, t.position.z), 460, 1.0);
        t.add(f);
        f.position.set(0, 0, 0);
        t.userData.filled = f;
        d.k.puff(V(t.position.x, 0.5, t.position.z), 0.3, 0.4);
        this.filled++;
        ui.progress(this.filled / 4);
        if (this.filled === 4) ui.next();
      },
      down(d, e, ui) {
        const t = this.nearest(d, e, d.tacos.filter((x) => !x.userData.filling));
        if (t) this.fill(d, t, ui);
      },
      async skip(d, ui) {
        for (const t of d.tacos.filter((x) => !x.userData.filling)) { this.fill(d, t, ui); await wait(160); }
      }
    },
    {
      title: 'Add the toppings',
      hint: 'Drag across the tacos to sprinkle',
      hintTilt: 'Shake the phone to sprinkle, or drag across',
      async start(d) {
        const { k } = d;
        this.phase = 'sprinkle';
        this.g = null;
        this.n = 0;
        this.done = false;
        k.fly(d.skillet, V(-5.5, 0, -1.8), 600, 0.3).then(() => { d.skillet.visible = false; });
        k.fly(d.warmer, V(5.5, 0, -1.6), 600, 0.3).then(() => { d.warmer.visible = false; });
        d.bowls = {};
        for (const [kind, at] of Object.entries(BOWLS)) {
          const b = TM.smallBowl();
          b.add(TM.bowlFill(kind));
          b.position.copy(at);
          b.scale.setScalar(0.001);
          k.stage.add(b);
          d.bowls[kind] = b;
          pop(k, b, 1, 420);
          await wait(80);
        }
      },
      progress(d, ui) {
        const cover = d.tacos.reduce((s, t) => s + Math.min(1, t.userData.toppings / 8), 0) / 4;
        const salsa = d.tacos.filter((t) => t.userData.salsa).length / 4;
        ui.progress(cover * 0.6 + salsa * 0.4);
        if (this.phase === 'sprinkle' && cover >= 1) {
          this.phase = 'tap';
          ui.hint('Tap each taco for tomato and avocado');
        }
        if (salsa >= 1 && !this.done) { this.done = true; ui.next(); }
      },
      // One shred falls from above the finger into the taco under it.
      async sprinkle(d, t, from, ui) {
        const u = t.userData;
        if (u.toppings >= 14) return;
        const n = u.toppings++;
        const kind = this.n++ % 2 ? 'cheese' : 'lettuce';
        const s = TM.shred(kind);
        s.position.copy(from);
        d.k.stage.add(s);
        this.progress(d, ui);
        const local = topSpot(n);
        await d.k.fly(s, t.position.clone().add(local), 300 + Math.random() * 120, 0.05, easeIn);
        t.attach(s);
      },
      async salsa(d, t, ui) {
        t.userData.salsa = true;
        const jobs = [];
        for (let j = 0; j < 4; j++) {
          const kind = j % 2 ? 'avocado' : 'tomato';
          const c = TM.dice(kind);
          const b = d.bowls[kind].position;
          c.position.set(b.x, 0.4, b.z);
          d.k.stage.add(c);
          jobs.push(d.k.fly(c, t.position.clone().add(topSpot(j + 3, 0.06)), 480, 0.9).then(() => t.attach(c)));
          await wait(70);
        }
        await Promise.all(jobs);
        this.progress(d, ui);
      },
      // A shake rains lettuce and cheese on every taco; harder shakes drop more.
      shake(d, strength, ui) {
        if (this.phase !== 'sprinkle') return;
        const n = Math.max(1, Math.round(strength * 1.5));
        for (const t of d.tacos) for (let j = 0; j < n; j++) this.sprinkle(d, t, V(t.position.x + (Math.random() - 0.5) * 0.3, 1.3 + Math.random() * 0.3, t.position.z + (Math.random() - 0.5) * 0.5), ui);
      },
      nearestX(d, p) {
        let best = null, bd = 0.7;
        if (Math.abs(p.z - HOLDER.z) > 1.3) return null;
        for (const t of d.tacos) { const dist = Math.abs(p.x - t.position.x); if (dist < bd) { bd = dist; best = t; } }
        return best;
      },
      down(d, e) { this.g = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; },
      move(d, e, ui) {
        const g = this.g;
        if (!g) return;
        if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 10) g.moved = true;
        if (this.phase !== 'sprinkle') return;
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 12) return;
        g.x = e.clientX; g.y = e.clientY;
        const p = d.k.point(e, 0.4);
        const t = this.nearestX(d, p);
        if (t) this.sprinkle(d, t, V(p.x + (Math.random() - 0.5) * 0.2, 1.1, t.position.z + (Math.random() - 0.5) * 0.4), ui);
      },
      up(d, e, ui) {
        const g = this.g;
        this.g = null;
        if (!g || g.moved) return;
        const p = d.k.point(e, 0.4);
        if (this.phase === 'sprinkle') {
          const t = this.nearestX(d, p);
          if (t) for (let j = 0; j < 3; j++) this.sprinkle(d, t, V(t.position.x + (Math.random() - 0.5) * 0.2, 1.1, t.position.z), ui);
        } else if (this.phase === 'tap') {
          let best = null, bd = 1.3;
          for (const t of d.tacos.filter((x) => !x.userData.salsa)) { const dist = flat(p, t.position); if (dist < bd) { bd = dist; best = t; } }
          if (best) this.salsa(d, best, ui);
        }
      },
      async skip(d, ui) {
        this.g = null;
        if (this.phase === 'sprinkle') {
          for (let pass = 0; pass < 8; pass++) {
            for (const t of d.tacos) if (t.userData.toppings < 8) this.sprinkle(d, t, V(t.position.x, 1.1, t.position.z), ui);
            await wait(70);
          }
          await wait(450);
        }
        for (const t of d.tacos.filter((x) => !x.userData.salsa)) { this.salsa(d, t, ui); await wait(150); }
      }
    },
    {
      title: 'Squeeze the lime',
      hint: 'Twist two fingers to squeeze, or press and hold',
      async start(d) {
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
        Object.values(d.bowls).forEach((b, i) => k.fly(b, V(b.position.x * 3, 0, -5), 600 + i * 60, 0.4).then(() => { b.visible = false; }));
        d.lime = TM.limeWedge();
        d.lime.position.copy(LIME);
        d.lime.rotation.y = -0.4;
        d.lime.scale.setScalar(0.001);
        k.stage.add(d.lime);
        await pop(k, d.lime, 1.5, 450);
        this.ready = true;
        k.tickers.add(this.tick = (dt) => this.squeeze(d, dt));
      },
      // Held: the lime rises over the row and moves along it, dripping on each taco in turn.
      squeeze(d, dt) {
        const twisting = performance.now() - this.twistAt < 600;
        const on = this.held || twisting;
        this.lift += ((on ? 1 : 0) - this.lift) * Math.min(1, dt * 6);
        const x = -1.5 + 3.0 * this.p;
        const over = V(x, 1.35, HOLDER.z + 0.05);
        d.lime.position.lerpVectors(LIME, over, this.lift);
        d.lime.rotation.x = -0.6 * this.lift;
        d.lime.rotation.y = -0.4 + this.spin;
        const pinch = on && this.lift > 0.7 ? 0.82 + Math.sin(performance.now() / 90) * 0.05 : 1;
        d.lime.scale.set(1.5, 1.5 * pinch, 1.5);
        if (this.held && this.lift > 0.8 && this.p < 1) this.p = Math.min(1, this.p + dt / 2.4);
        if (on && this.lift > 0.8 && !this.finished) {
          this.ui.progress(this.p);
          this.drip += dt;
          if (this.drip > 0.07) { this.drip = 0; this.dropFrom(d, d.lime.position); }
        }
        if (this.p >= 1) this.finish(d);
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
      async finish(d) {
        if (this.finished) return;
        this.finished = true;
        this.held = false;
        await wait(350);
        d.k.tickers.delete(this.tick);
        d.lime.scale.setScalar(1.5);
        await d.k.fly(d.lime, LIME, 450, 0.4);
        d.lime.rotation.set(0, -0.4, 0);
        this.ui.next();
      },
      // Each twist wrings the lime: about one full turn of the fingers squeezes it dry.
      twist(d, da) {
        if (!this.ready || this.finished) return;
        this.twistAt = performance.now();
        this.spin += da;
        this.p = Math.min(1, this.p + Math.abs(da) / (Math.PI * 1.6) * Math.max(0.3, this.lift));
        this.ui.progress(this.p);
        if (this.p >= 1) this.finish(d);
      },
      twoDown() { this.held = false; this.two = true; },
      twoUp() { this.two = false; },
      down() { if (this.ready && !this.two) this.held = true; },
      up() { this.held = false; },
      async skip() {
        while (!this.ready) await wait(50);
        this.held = true;
      },
      end(d) { this.held = false; d.k.tickers.delete(this.tick); }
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
