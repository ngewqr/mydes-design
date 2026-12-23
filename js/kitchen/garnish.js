// Toppings on a finished dish. A portion lands where the cook taps, sits on whatever it landed on
// (so it rides along when that piece is lifted, eaten or packed), and can be undone.
// The gift link carries each portion's spot, and the recipient's table rebuilds them.
import * as THREE from 'three';
import { TOPPINGS, IDS } from './extras.js';
import { ease } from './scene.js';

const UP = new THREE.Vector3(0, 1, 0);
const MAX = 80;
// Portions are modelled at true size; on a phone the table is far away, so they are drawn bigger.
const SIZE = 1.7;
const box = new THREE.Box3();

export class Garnish {
  constructor(k) {
    this.k = k;
    this.items = [];
    this.batch = 0;
    this.down = new THREE.Raycaster();
  }

  clear() { this.items = []; }
  get count() { return this.items.length; }
  get full() { return this.items.length >= MAX; }

  // Only meshes a person can see count as somewhere to land.
  solid(hit) {
    const m = hit.object.material;
    const one = Array.isArray(m) ? m[0] : m;
    if (!one || one.visible === false || one.colorWrite === false) return false;
    if (one.transparent && one.opacity < 0.3) return false;
    for (let o = hit.object; o; o = o.parent) if (!o.visible) return false;
    return true;
  }

  first(hits) {
    for (const h of hits) if (h.face && this.solid(h)) return h;
    return null;
  }

  // The surface under the finger.
  hitAt(e) {
    this.k.setPointer(e);
    return this.first(this.k.ray.intersectObjects(this.k.stage.children, true));
  }

  // The surface straight below a point.
  hitBelow(x, y, z) {
    this.down.set(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0));
    this.down.camera = this.k.camera;
    return this.first(this.down.intersectObjects(this.k.stage.children, true));
  }

  // A spot on the food: somewhere near the middle of the dish, seen from above.
  hitRandom(focus) {
    let sphere = null;
    if (focus) {
      box.setFromObject(focus);
      if (!box.isEmpty()) sphere = box.getBoundingSphere(new THREE.Sphere());
    }
    if (!sphere) {
      for (const c of this.k.stage.children) {
        if (!c.visible) continue;
        box.setFromObject(c);
        if (box.isEmpty()) continue;
        const s = box.getBoundingSphere(new THREE.Sphere());
        if (!sphere || s.radius > sphere.radius) sphere = s;
      }
    }
    if (!sphere) return null;
    // Food stands taller than the board or plate it is on: of a few tries, keep one of the higher spots.
    const r = Math.min(sphere.radius * 0.6, 1.2), hits = [];
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
      const h = this.hitBelow(sphere.center.x + Math.cos(a) * d, sphere.center.y + sphere.radius + 2, sphere.center.z + Math.sin(a) * d);
      if (h) hits.push(h);
    }
    if (!hits.length) return null;
    const top = Math.max(...hits.map((h) => h.point.y));
    const high = hits.filter((h) => h.point.y >= top - 0.12);
    return high[Math.floor(Math.random() * high.length)];
  }

  // Puts one portion of `id` on a hit. Returns false when the dish is already full.
  add(id, hit, { batch = ++this.batch, seed = Math.floor(Math.random() * 9999), spin = Math.random() * Math.PI * 2, drop = true } = {}) {
    if (!hit || this.full || !TOPPINGS[id]) return false;
    const obj = new THREE.Group();
    obj.add(TOPPINGS[id].make(seed));
    obj.scale.setScalar(SIZE);
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (n.y < 0.35) n.copy(UP); else n.lerp(UP, 0.4).normalize();
    obj.quaternion.setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
    obj.position.copy(hit.point);
    obj.userData.topping = true;
    obj.traverse((o) => { o.raycast = () => {}; });
    const rec = [IDS.indexOf(id), Math.round(hit.point.x * 100), Math.round(hit.point.y * 100), Math.round(hit.point.z * 100), Math.round(spin * 100), seed];
    this.k.stage.add(obj);
    obj.updateMatrixWorld(true);
    // Sit on what it landed on, so it goes wherever that goes.
    if (hit.object !== this.k.stage) hit.object.attach(obj);
    const item = { obj, id, rec, batch, host: hit.object, gone: false };
    this.items.push(item);
    if (drop) {
      const s = obj.scale.clone(), p = obj.position.clone(), lift = n.clone().multiplyScalar(0.6);
      const local = obj.parent.worldToLocal(obj.getWorldPosition(new THREE.Vector3()).add(lift)).sub(p);
      this.k.tween(380, (e) => {
        obj.position.copy(p).addScaledVector(local, 1 - e);
        obj.scale.copy(s).multiplyScalar(Math.max(0.001, 0.4 + 0.6 * e));
      }, ease.back);
    }
    return true;
  }

  undo() {
    const b = this.items.length && this.items[this.items.length - 1].batch;
    if (!b) return 0;
    const out = this.items.filter((t) => t.batch === b);
    this.items = this.items.filter((t) => t.batch !== b);
    for (const t of out) {
      const s = t.obj.scale.clone();
      this.k.tween(220, (e) => t.obj.scale.copy(s).multiplyScalar(Math.max(0.001, 1 - e))).then(() => t.obj.removeFromParent());
    }
    return out.length;
  }

  // ---------- Eating ----------
  // Toppings that landed on the plate, the broth or a piece that has since been cut up move onto the
  // nearest piece still to be eaten, so they go with it.
  rehome(eatables) {
    if (!eatables.length) return;
    const centres = eatables.map((e) => { box.setFromObject(e); return box.isEmpty() ? e.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3()); });
    const w = new THREE.Vector3();
    for (const t of this.items) {
      if (t.gone) continue;
      if (eatables.some((e) => under(t.obj, e)) && shown(t.obj)) continue;
      t.obj.getWorldPosition(w);
      let best = -1, bd = 1.3;
      centres.forEach((c, i) => { const dd = c.distanceTo(w); if (dd < bd) { bd = dd; best = i; } });
      if (best >= 0) eatables[best].attach(t.obj);
    }
  }

  // Whatever sat on a piece that was just eaten is gone with it.
  eaten(piece) {
    if (shown(piece) && !piece.userData.eaten) return;
    for (const t of this.items) if (under(t.obj, piece)) t.gone = true;
  }

  // Anything left on the table when the food is finished shrinks away.
  sweep() {
    for (const t of this.items) {
      if (t.gone || !shown(t.obj)) continue;
      t.gone = true;
      const s = t.obj.scale.clone();
      this.k.tween(300, (e) => t.obj.scale.copy(s).multiplyScalar(Math.max(0.001, 1 - e))).then(() => { t.obj.visible = false; });
    }
  }

  // ---------- Gift links ----------
  save() { return this.items.map((t) => t.rec); }

  load(recs) {
    if (!Array.isArray(recs)) return;
    for (const r of recs.slice(0, MAX)) {
      if (!Array.isArray(r) || r.length < 6) continue;
      const id = IDS[r[0]];
      if (!id) continue;
      const [x, y, z] = [r[1] / 100, r[2] / 100, r[3] / 100];
      if (![x, y, z].every(Number.isFinite)) continue;
      let hit = this.hitBelow(x, y + 0.35, z);
      if (!hit || hit.point.y < y - 0.4) hit = { point: new THREE.Vector3(x, y, z), face: { normal: UP.clone() }, object: this.k.stage };
      this.add(id, hit, { seed: r[5] | 0, spin: (r[4] | 0) / 100, drop: false });
    }
  }
}

function under(o, root) {
  for (let p = o; p; p = p.parent) if (p === root) return true;
  return false;
}

function shown(o) {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
