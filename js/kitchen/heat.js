// Real cooking time. A heat step hands its food to a Heat: the food cooks while the heat is on,
// a gauge runs from raw to just right to overdone, and the cook decides when to take it off.
// Left too long, the food is ruined and has to go in the bin, and the dish starts again.
//
//   const h = ui.heat({ food: 'chicken', ruin: 'rubbery', cookS: 5, objects: [d.chicken], action: 'Take it out' });
//   h.on = held;              // while the heat is applied (default true); once cooked it keeps going anyway
//   h.level                   // 0..1 raw to cooked, 1..2 overcooking, 2 ruined
//   const how = await h.done; // 'perfect' or 'over' once taken off; never settles if ruined
//   h.takeOff();              // a dish gesture (flick out, drag off, flip) can take it off too
//   plural: true reads "The dumplings are…"; ruinTitle overrides the ruined card's title.
import * as THREE from 'three';

const LOOK = {
  // Burnt food goes dark brown to black; boiled or steamed food goes pale, grey and slumps.
  burn: { color: new THREE.Color(0x24150C), rough: 0.95, squash: 0.92, smoke: 0x4A403A },
  boil: { color: new THREE.Color(0xC9C2B0), rough: 0.9, squash: 0.82, smoke: 0xFFFFFF }
};

const WORDS = {
  burn: { good: 'Smells good. Take it off now?', over: 'Getting too dark…', bad: 'Something is burning!' },
  boil: { good: 'Looks done. Take it out now?', over: 'Going soft…', bad: 'Way overcooked!' }
};

export class Heat {
  constructor(k, opts, hooks) {
    this.k = k;
    this.o = Object.assign({ food: 'it', kind: 'burn', ruin: opts.kind === 'boil' ? 'mushy' : 'burnt', cookS: 5, goodS: 4, overS: 3, objects: [], action: 'Take it off' }, opts);
    this.hooks = hooks;
    this.on = true;
    // Past cooked, the gauge spans: just right for goodS seconds, overdone for overS, then 1.5 s to ruin.
    const span = this.o.goodS + this.o.overS + 1.5;
    this.goodEnd = this.o.goodS / span;
    this.overEnd = (this.o.goodS + this.o.overS) / span;
    this.level = 0;
    this.state = 'raw';
    this.mats = null;
    this.done = new Promise((res) => { this.resolve = res; });
    this.tick = (dt) => this.step(dt);
    k.tickers.add(this.tick);
    hooks.show(this);
  }

  // Taking it off before it is cooked only tells the cook it is not ready.
  takeOff() {
    if (this.state === 'off' || this.state === 'ruined') return false;
    if (this.level < 1) { this.hooks.say(`The ${this.o.food} ${this.o.plural ? 'are' : 'is'} still raw. Give ${this.o.plural ? 'them' : 'it'} a bit longer`); return false; }
    const how = this.level - 1 < this.goodEnd ? 'perfect' : 'over';
    this.stop('off');
    this.hooks.off(this, how);
    this.resolve(how);
    return true;
  }

  stop(state = 'off') {
    this.state = state;
    this.k.tickers.delete(this.tick);
    this.hooks.hide(this);
  }

  step(dt) {
    if (this.state === 'off' || this.state === 'ruined') return;
    const o = this.o;
    if (this.level < 1) {
      if (this.on) this.level = Math.min(1, this.level + dt / o.cookS);
      if (this.level >= 1) this.cooked();
    } else {
      // Once it is cooked the heat in the pan keeps going, whether or not the cook is still pressing.
      this.level = Math.min(2, this.level + dt / (o.goodS + o.overS + 1.5));
      const over = this.level - 1, goodEnd = this.goodEnd, overEnd = this.overEnd;
      const state = over < goodEnd ? 'good' : over < overEnd ? 'over' : 'bad';
      if (state !== this.state) { this.state = state; if (state !== 'good') this.hooks.say(WORDS[o.kind][state]); }
      // The food changes as it overcooks.
      const t = Math.max(0, (over - goodEnd) / (1 - goodEnd));
      this.look(t);
      if (state !== 'good' && Math.random() < dt * (2 + t * 10)) this.smoke(t);
      if (this.level >= 2) this.ruin();
    }
    this.hooks.gauge(this);
  }

  cooked() {
    this.state = 'good';
    // Remember each piece's cooked look, so overcooking can move away from it.
    this.mats = [];
    for (const root of this.o.objects) {
      if (!root) continue;
      root.traverse((m) => {
        if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
        m.material = m.material.clone();
        this.mats.push({ m, color: m.material.color.clone(), rough: m.material.roughness });
      });
      root.userData.heatScale = root.userData.heatScale || root.scale.clone();
    }
    // The prompt follows the button: "Smells good. Flip them now?"
    const act = this.o.action.charAt(0).toLowerCase() + this.o.action.slice(1);
    this.hooks.say(this.o.goodText || `${this.o.kind === 'boil' ? 'Looks done' : 'Smells good'}. ${act.charAt(0).toUpperCase() + act.slice(1)} now?`);
  }

  look(t) {
    if (this.o.look) return this.o.look(t);
    const L = LOOK[this.o.kind];
    for (const x of this.mats || []) {
      x.m.material.color.copy(x.color).lerp(L.color, t * 0.9);
      x.m.material.roughness = x.rough + (L.rough - x.rough) * t;
    }
    for (const root of this.o.objects) {
      if (!root || !root.userData.heatScale) continue;
      const s = root.userData.heatScale;
      root.scale.set(s.x, s.y * (1 - (1 - L.squash) * t), s.z);
    }
  }

  smoke(t) {
    const root = this.o.objects.find((o) => o && o.visible);
    if (!root) return;
    const at = root.getWorldPosition(new THREE.Vector3());
    at.y += 0.4;
    this.k.puff(at, 0.6, 0.5 + t * 0.6, LOOK[this.o.kind].smoke);
  }

  ruin() {
    this.look(1);
    for (let i = 0; i < 10; i++) this.smoke(1);
    this.stop('ruined');
    this.hooks.ruined(this);
  }
}

// A kitchen bin that pops up at the edge of the table for ruined food.
export function bin() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0x6E7B6A, roughness: 0.6, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 1.1, 24, 1, true), m);
  body.material.side = THREE.DoubleSide;
  body.position.y = 0.55;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), m);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.02;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 32), new THREE.MeshStandardMaterial({ color: 0x4F5A4C, roughness: 0.5 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.1;
  g.add(body, floor, rim);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
