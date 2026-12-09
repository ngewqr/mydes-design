// Sushi rolls: lay the nori on the bamboo mat, spread the rice, lay the fillings, roll it up with
// the mat, slice the roll, pour the soy sauce. Eaten with chopsticks, or given in a bento box.
import * as THREE from 'three';
import { ease } from './scene.js';
import * as M from './models.js';
import * as Z from './sushi-models.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeIn = (t) => t * t * t;
const pop = (k, obj, s = 1, ms = 380) => k.tween(ms, (e) => obj.scale.setScalar(Math.max(0.001, s * e)), ease.back);

// Everything sits in one group, a little larger than table units so the mat fills a phone, and
// nudged away from the buttons at the bottom. Positions below are inside that group.
const SC = 1.2, ROOT_Z = -0.25;
const toLocal = (w) => V(w.x / SC, w.y / SC, (w.z - ROOT_Z) / SC);
const pt = (d, e, y) => toLocal(d.k.point(e, y * SC));
function makeRoot(k) {
  const root = new THREE.Group();
  root.scale.setScalar(SC);
  root.position.z = ROOT_Z;
  k.stage.add(root);
  return root;
}

// Layout on the table (z grows towards the person).
const MAT_Z = 0.3;
const SHEET = V(0, 0.1, MAT_Z);                   // centre of the nori on the mat
const Z_NEAR = MAT_Z + Z.NORI_D / 2;              // 1.3, where rolling starts
const Z_FAR = MAT_Z - Z.NORI_D / 2;               // -0.7
const RICE = { x0: -Z.NORI_W / 2, x1: Z.NORI_W / 2, z0: Z_FAR + 0.3, z1: Z_NEAR }; // bare strip at the far edge
const GX = 12, GZ = 9;
const STACK = V(1.4, 0, -1.65);
const BOWL = V(-1.35, 0, -1.65);
const PLATE = V(0, 0, -1.75);
const BOARD = V(0, 0, -0.3);
const BOARD_TOP = 0.13;
const SLOTS = [[-0.85, -0.72], [0, -0.72], [0.85, -0.72], [-0.85, 0.12], [0, 0.12], [0.85, 0.12]].map(([x, z]) => V(x, 0, z));
const DISH = V(1.3, 0, 1.5);
const LEAF = V(0.12, 0, 1.5);
const KINDS = ['salmon', 'cucumber', 'avocado'];
const STRIP_Z = { salmon: Z_NEAR - 0.3, cucumber: Z_NEAR - 0.47, avocado: Z_NEAR - 0.64 };

function addSticks(d) {
  d.sticks = M.chopsticks();
  d.sticks.position.set(-1.05, 0.02, 1.6);
  d.sticks.rotation.y = 0.6;
  d.root.add(d.sticks);
  return d.sticks;
}

function addSides(d, done = true) {
  d.dish = M.dipDish();
  d.dish.position.copy(DISH);
  d.dish.scale.setScalar(1.2);
  d.dish.userData.sauce.material.color.setHex(Z.S.soy);
  d.dish.userData.sauce.visible = done;
  d.dish.userData.sauce.position.y = 0.13;
  d.leaf = Z.leaf();
  d.leaf.position.copy(LEAF);
  d.leaf.rotation.y = 0.15;
  d.wasabi = Z.wasabi();
  d.wasabi.position.set(LEAF.x - 0.22, 0.02, LEAF.z);
  d.ginger = [];
  for (let i = 0; i < 4; i++) {
    const g = Z.gingerSlice();
    g.position.set(LEAF.x + 0.1 + i * 0.09, 0.035 + i * 0.012, LEAF.z + (i % 2 ? 0.04 : -0.04));
    g.rotation.set(0.25, -0.5 + i * 0.25, 0.2);
    d.ginger.push(g);
  }
  d.root.add(d.dish, d.leaf, d.wasabi, ...d.ginger);
}

const WRAP = Math.PI * 0.8;
// Mat slats curl around the roll: those past the roll's centre wrap around a circle.
function layMat(d, zc, yc, Rm, on) {
  for (const s of d.mat.userData.slats) {
    const z0 = s.userData.z0 + MAT_Z;
    const a = z0 - zc;
    if (!on || a <= 0) { s.position.set(0, d.mat.userData.r, s.userData.z0); continue; }
    // Around the front of the roll, then the rest of the mat leans back over it, held by the edge.
    const phi = Math.min(a / Rm, WRAP), rest = Math.max(0, a - WRAP * Rm);
    s.position.set(0, yc - Rm * Math.cos(phi) + rest * Math.sin(WRAP), zc + Rm * Math.sin(phi) + rest * Math.cos(WRAP) - MAT_Z);
  }
}

export const sushi = {
  id: 'sushi',
  name: 'Sushi rolls',
  blurb: 'Roll them in a bamboo mat, slice, dip in soy',
  color: '#2E6B57',
  piece: 'piece',
  ready: 'Sushi is ready',
  wrapHint: 'Into the bento box, tied with string',
  openHint: 'Tap the bento box to open it',

  setup(k) {
    k.renderer.localClippingEnabled = true;
    const d = { k, strips: [], pieces: [], root: makeRoot(k) };
    d.mat = Z.bambooMat();
    d.mat.position.set(0, 0, MAT_Z);
    d.root.add(d.mat);

    // Everything that lies flat on the mat is cut away behind the roll as it rolls up.
    d.clip = new THREE.Plane(V(0, 0, -1), 10);
    d.sheet = new THREE.Group();
    d.sheet.add(Z.noriSheet(d.clip));

    // Rice: a plane revealed through a painted mask, plus grains that pop up where you spread.
    const mc = document.createElement('canvas');
    mc.width = 264; mc.height = 204;
    const mg = mc.getContext('2d');
    mg.fillStyle = '#000'; mg.fillRect(0, 0, mc.width, mc.height);
    d.mask = { c: mc, g: mg, tex: new THREE.CanvasTexture(mc) };
    const rw = RICE.x1 - RICE.x0, rd = RICE.z1 - RICE.z0;
    const rice = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), M.mat(0xffffff, { map: Z.riceTexture(), alphaMap: d.mask.tex, alphaTest: 0.5, roughness: 0.85, clippingPlanes: [d.clip], clipShadows: true }));
    rice.rotation.x = -Math.PI / 2;
    rice.position.set(0, 0.012, (RICE.z0 + RICE.z1) / 2 - MAT_Z);
    rice.receiveShadow = true;
    d.sheet.add(rice);

    const PER = 14;
    const grainGeo = new THREE.SphereGeometry(0.03, 7, 5);
    grainGeo.scale(1.9, 0.62, 1);
    d.grains = new THREE.InstancedMesh(grainGeo, M.mat(Z.S.rice, { roughness: 0.55, clippingPlanes: [d.clip], clipShadows: true }), GX * GZ * PER);
    d.grains.frustumCulled = false;
    d.grains.castShadow = true;
    d.grains.receiveShadow = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    d.cells = [];
    const cw = rw / GX, cd = rd / GZ;
    for (let iz = 0; iz < GZ; iz++) for (let ix = 0; ix < GX; ix++) {
      const c = { x: RICE.x0 + (ix + 0.5) * cw, z: RICE.z0 + (iz + 0.5) * cd, covered: false, grains: [] };
      for (let j = 0; j < PER; j++) {
        const id = d.cells.length * PER + j;
        d.grains.setMatrixAt(id, zero);
        c.grains.push({ id, p: V(c.x + (Math.random() - 0.5) * cw * 1.1, 0.02 + Math.random() * 0.025, c.z - MAT_Z + (Math.random() - 0.5) * cd * 1.1), r: Math.random() * Math.PI, s: 0.8 + Math.random() * 0.45 });
      }
      d.cells.push(c);
    }
    d.cellSize = { cw, cd };
    d.sheet.add(d.grains);
    d.grainAnims = [];
    const dummy = new THREE.Object3D();
    k.tickers.add(d.grainTick = (dt, now) => {
      if (!d.grainAnims.length) return;
      d.grainAnims = d.grainAnims.filter((a) => {
        const t = Math.min(1, (now - a.t0) / 300);
        const s = Math.max(0.001, ease.back(t));
        for (const g of a.c.grains) {
          dummy.position.copy(g.p);
          dummy.rotation.set(0, g.r, 0.15);
          dummy.scale.setScalar(g.s * s);
          dummy.updateMatrix();
          d.grains.setMatrixAt(g.id, dummy.matrix);
        }
        return t < 1;
      });
      d.grains.instanceMatrix.needsUpdate = true;
    });

    // The sheet starts on top of a small stack of nori by the mat.
    d.stack = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const n = Z.noriSheet();
      n.position.y = 0.01 + i * 0.014;
      n.rotation.y = 0.3 + (i - 0.5) * 0.12;
      d.stack.add(n);
    }
    d.stack.position.copy(STACK);
    d.stack.scale.setScalar(0.42);
    d.sheet.position.set(STACK.x, 0.045, STACK.z);
    d.sheet.rotation.y = 0.3;
    d.sheet.scale.setScalar(0.42);
    d.root.add(d.stack, d.sheet);
    return d;
  },

  steps: [
    {
      title: 'Lay the nori',
      hint: 'Tap to put the nori on the mat',
      start() { this.done = false; },
      async lay(d, ui) {
        if (this.done) return;
        this.done = true;
        const { k } = d;
        ui.progress(1);
        const r0 = d.sheet.rotation.y;
        k.tween(650, (e) => { d.sheet.scale.setScalar(0.42 + 0.58 * e); d.sheet.rotation.y = r0 * (1 - e); });
        await k.fly(d.sheet, SHEET, 650, 1.1);
        await k.tween(220, (e) => { d.sheet.position.y = SHEET.y + Math.sin(Math.PI * e) * 0.03; });
        ui.next();
      },
      down(d, e, ui) { this.lay(d, ui); },
      skip(d, ui) { this.lay(d, ui); }
    },
    {
      title: 'Spread the rice',
      hint: 'Drag over the nori to spread the rice',
      async start(d) {
        const { k } = d;
        this.last = null;
        this.finished = false;
        k.fly(d.stack, V(5, 0, STACK.z), 600, 0.3).then(() => { d.stack.visible = false; });
        d.bowl = Z.riceBowl();
        d.bowl.position.copy(BOWL);
        d.bowl.scale.setScalar(0.001);
        d.paddle = Z.paddle();
        d.paddle.position.set(BOWL.x + 0.2, 0.62, BOWL.z + 0.25);
        d.paddle.rotation.set(-0.5, 0.4, 0);
        d.paddle.scale.setScalar(0.001);
        d.root.add(d.bowl, d.paddle);
        pop(k, d.bowl, 0.95, 450);
        await pop(k, d.paddle, 1, 450);
      },
      cover(d, c) {
        if (c.covered) return;
        c.covered = true;
        const { g } = d.mask;
        const px = (c.x - RICE.x0) * 120, py = (c.z - RICE.z0) * 120;
        const cw = d.cellSize.cw * 120, cd = d.cellSize.cd * 120;
        g.fillStyle = '#fff';
        g.fillRect(px - cw * 0.5, py - cd * 0.5, cw, cd);
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.arc(px + (Math.random() - 0.5) * cw * 1.1, py + (Math.random() - 0.5) * cd * 1.1, cw * (0.25 + Math.random() * 0.25), 0, Math.PI * 2);
          g.fill();
        }
        d.mask.tex.needsUpdate = true;
        d.grainAnims.push({ c, t0: performance.now() });
      },
      paintAt(d, p, ui) {
        for (const c of d.cells) if (!c.covered && Math.hypot(c.x - p.x, c.z - p.z) < 0.3) this.cover(d, c);
        this.progress(d, ui);
      },
      progress(d, ui) {
        const n = d.cells.filter((c) => c.covered).length / d.cells.length;
        ui.progress(n / 0.9);
        d.bowl.userData.rice.scale.y = 0.42 * (1 - n * 0.7);
        if (n >= 0.9 && !this.finished) this.finish(d, ui);
      },
      async finish(d, ui) {
        this.finished = true;
        this.last = null;
        d.cells.filter((x) => !x.covered).forEach((c, i) => setTimeout(() => this.cover(d, c), i * 12));
        await wait(300);
        d.mask.g.fillStyle = '#fff';
        d.mask.g.fillRect(0, 0, d.mask.c.width, d.mask.c.height);
        d.mask.tex.needsUpdate = true;
        d.k.fly(d.paddle, V(BOWL.x + 0.2, 0.62, BOWL.z + 0.25), 400, 0.3);
        await wait(450);
        ui.next();
      },
      movePaddle(d, p) {
        d.paddle.position.set(p.x + 0.05, 0.22, p.z + 0.05);
        d.paddle.rotation.set(-0.25, 0.3, 0);
      },
      down(d, e, ui) {
        if (this.finished) return;
        const p = pt(d, e, 0.12);
        this.last = p;
        this.movePaddle(d, p);
        this.paintAt(d, p, ui);
      },
      move(d, e, ui) {
        if (!this.last || this.finished) return;
        const p = pt(d, e, 0.12);
        const from = this.last;
        const n = Math.ceil(flat(p, from) / 0.1);
        for (let i = 1; i <= n && !this.finished; i++) this.paintAt(d, from.clone().lerp(p, i / n), ui);
        if (this.finished) return;
        this.last = p;
        this.movePaddle(d, p);
      },
      up() { this.last = null; },
      async skip(d, ui) {
        if (this.finished) return;
        this.last = null;
        // The paddle sweeps back and forth across the sheet.
        const rows = 4;
        for (let r = 0; r < rows && !this.finished; r++) {
          const z = RICE.z0 + 0.2 + (r / (rows - 1)) * (RICE.z1 - RICE.z0 - 0.4);
          const x0 = r % 2 ? 1.05 : -1.05;
          await d.k.tween(420, (e) => {
            if (this.finished) return;
            const p = V(x0 * (1 - 2 * e), 0.12, z);
            this.movePaddle(d, p);
            this.paintAt(d, p, ui);
          }, ease.linear);
        }
        if (!this.finished) this.finish(d, ui);
      }
    },
    {
      title: 'Add the fillings',
      hint: 'Tap the salmon, cucumber and avocado',
      async start(d) {
        const { k } = d;
        this.left = [...KINDS];
        k.fly(d.bowl, V(-5, 0, BOWL.z), 600, 0.3).then(() => { d.bowl.visible = false; });
        k.fly(d.paddle, V(-5, 0.3, BOWL.z), 600, 0.3).then(() => { d.paddle.visible = false; });
        d.plate = M.plate(0.82);
        d.plate.position.copy(PLATE);
        d.plate.scale.setScalar(0.001);
        d.root.add(d.plate);
        d.sources = {};
        pop(k, d.plate, 1, 420);
        await wait(150);
        KINDS.forEach((kind, i) => {
          const s = Z.fillingSource(kind);
          s.position.set(PLATE.x - 0.5 + i * 0.5, 0.07, PLATE.z + (i === 1 ? 0.15 : -0.05));
          s.rotation.y = kind === 'cucumber' ? 0.2 : -0.15;
          s.scale.setScalar(0.001);
          d.root.add(s);
          d.sources[kind] = s;
          pop(k, s, 1, 380);
        });
      },
      async lay(d, kind, ui) {
        const { k } = d;
        this.left = this.left.filter((x) => x !== kind);
        const src = d.sources[kind];
        k.tween(250, (e) => src.scale.setScalar(Math.max(0.001, 1 - e)));
        const s = Z.fillingStrip(kind, d.clip);
        s.position.set(src.position.x, 0.3, src.position.z);
        s.scale.set(0.25, 1, 1);
        d.root.add(s);
        d.strips.push(s);
        ui.progress(1 - this.left.length / 3);
        k.tween(480, (e) => s.scale.set(0.25 + 0.75 * e, 1, 1));
        await k.fly(s, V(0, SHEET.y + 0.075, STRIP_Z[kind]), 480, 0.8);
        src.visible = false;
        if (!this.left.length && !d.filled) { d.filled = true; await wait(200); ui.next(); }
      },
      down(d, e, ui) {
        if (!this.left || !this.left.length) return;
        const p = pt(d, e, 0.1);
        let best = null, bd = 1.0;
        for (const kind of this.left) { const dist = flat(p, d.sources[kind].position); if (dist < bd) { bd = dist; best = kind; } }
        this.lay(d, best || this.left[0], ui);
      },
      async skip(d, ui) {
        for (const kind of [...(this.left || [])]) { this.lay(d, kind, ui); await wait(160); }
      }
    },
    {
      title: 'Roll it up',
      hint: 'Drag up to roll it with the mat',
      start(d, ui) {
        const { k } = d;
        this.p = 0; this.target = 0; this.drag = null; this.finished = false; this.phase = 'roll'; this.skipping = false; this.pulsing = false; this.f = 1;
        k.fly(d.plate, V(0, 0, -5), 600, 0.2).then(() => { d.plate.visible = false; });
        d.log = Z.roll();
        d.log.visible = false;
        d.root.add(d.log);
        d.pieces = d.log.userData.pieces;
        k.tickers.add(this.tick = (dt) => {
          if (this.finished) return;
          if (this.p < this.target) {
            this.p = Math.min(this.target, this.p + Math.max(0.004, (this.target - this.p) * Math.min(1, dt * 7)));
            this.apply(d, this.p);
            ui.progress(this.p);
            if (this.p >= 1) this.finish(d, ui);
          }
        });
      },
      apply(d, p) {
        const contact = Z_NEAR - p * Z.NORI_D;
        const R = 0.13 + (Z.R_LOG - 0.13) * Math.sqrt(p);
        const zc = contact + R * 0.55, yc = 0.1 + R;
        d.clip.constant = contact * SC + ROOT_Z;
        d.log.visible = p > 0.01;
        d.log.position.set(0, yc, zc);
        d.log.scale.set(1, R / Z.R_LOG, R / Z.R_LOG);
        d.log.rotation.x = -(p * Z.NORI_D) / 0.26;
        layMat(d, zc, yc, R + 0.055, p > 0.01);
        this.wrap = { zc, yc, R };
      },
      // Rolled: now squeeze it tight inside the mat.
      finish(d, ui) {
        this.finished = true;
        d.k.tickers.delete(this.tick);
        d.sheet.visible = false;
        d.strips.forEach((s) => { s.visible = false; });
        this.phase = 'squeeze';
        this.squeeze = 0;
        ui.progress(0);
        ui.hint('Pinch to squeeze it tight, or tap');
        if (this.skipping) this.autoSqueeze(d, ui);
      },
      // f < 1 squashes the wrapped mat and the roll inside it.
      press(d, f) {
        const { zc, yc, R } = this.wrap;
        d.log.scale.set(1, f, 1 / Math.sqrt(f));
        layMat(d, zc, yc - (1 - f) * R * 0.5, (R + 0.055) * f + 0.0, true);
      },
      add(d, amount, ui) {
        if (this.phase !== 'squeeze') return;
        this.squeeze = Math.min(1, this.squeeze + amount);
        ui.progress(this.squeeze);
        if (this.squeeze >= 1) this.unroll(d, ui);
      },
      async pulse(d, ui) {
        if (this.pulsing || this.phase !== 'squeeze') return;
        this.pulsing = true;
        this.add(d, 0.34, ui);
        await d.k.tween(280, (e) => this.press(d, 1 - 0.14 * Math.sin(Math.PI * e)));
        this.pulsing = false;
      },
      async autoSqueeze(d, ui) {
        for (let i = 0; i < 3 && this.phase === 'squeeze'; i++) { this.pulsing = false; await this.pulse(d, ui); }
      },
      async unroll(d, ui) {
        this.phase = 'done';
        const { k } = d;
        await k.tween(200, (e) => this.press(d, this.f + (1 - this.f) * e));
        // The mat peels back open.
        const from = d.mat.userData.slats.map((s) => s.position.clone());
        await k.tween(650, (e) => {
          d.mat.userData.slats.forEach((s, i) => {
            const to = V(0, d.mat.userData.r, s.userData.z0);
            s.position.lerpVectors(from[i], to, e);
            s.position.y += Math.sin(Math.PI * e) * 0.35 * Math.max(0, from[i].y - 0.1);
          });
        });
        ui.next();
      },
      down(d, e, ui) {
        // In the squeeze a one-finger tap squeezes too, unless a second finger joins for a pinch.
        if (this.phase === 'squeeze') { this.pending = true; return; }
        if (!this.finished) this.drag = { y: e.clientY };
      },
      move(d, e) {
        if (!this.drag || this.finished) return;
        const dy = this.drag.y - e.clientY;
        if (dy > 0) this.target = Math.min(1, this.target + dy / (d.k.canvas.clientHeight * 0.6));
        this.drag.y = e.clientY;
      },
      up(d, e, ui) {
        this.drag = null;
        if (this.pending) setTimeout(() => { if (this.pending) { this.pending = false; this.pulse(d, ui); } }, 60);
      },
      // A quick flick up gives the roll an extra push.
      flick(d, v) {
        if (this.finished || v.vy > -300) return;
        this.target = Math.min(1, this.target + Math.min(0.35, -v.vy / 4000));
      },
      twoDown() { this.drag = null; this.pending = false; this.f = 1; },
      pinch(d, ratio, ui) {
        if (this.phase !== 'squeeze' || this.pulsing) return;
        this.f = Math.max(0.82, Math.min(1, (this.f || 1) * ratio));
        this.press(d, this.f);
        if (ratio < 1) this.add(d, (1 - ratio) * 0.9, ui);
      },
      twoUp(d) {
        if (this.phase !== 'squeeze') return;
        const f0 = this.f || 1;
        this.f = 1;
        d.k.tween(220, (e) => this.press(d, f0 + (1 - f0) * e), ease.back);
      },
      skip(d, ui) {
        this.drag = null;
        this.skipping = true;
        if (this.phase === 'squeeze') this.autoSqueeze(d, ui);
        else this.target = 1;
      },
      end() { this.drag = null; }
    },
    {
      title: 'Slice the roll',
      hint: 'Swipe down across each mark',
      async start(d) {
        const { k } = d;
        this.drag = null;
        this.chain = Promise.resolve();
        this.cuts = 0;
        this.done = false;
        k.fly(d.mat, V(5, 0, MAT_Z), 650, 0.3).then(() => { d.mat.visible = false; });
        d.board = Z.board();
        d.board.position.copy(BOARD);
        d.board.scale.setScalar(0.001);
        d.root.add(d.board);
        await pop(k, d.board, 1, 480);
        const r0 = d.log.rotation.x % (Math.PI * 2);
        k.tween(600, (e) => { d.log.rotation.x = r0 * (1 - e); });
        await k.fly(d.log, V(0, BOARD_TOP + Z.R_LOG, BOARD.z), 600, 0.6);
        d.marks = [];
        for (let j = 0; j < Z.PIECES - 1; j++) {
          const m = Z.cutMark();
          m.position.set((j - (Z.PIECES - 2) / 2) * Z.H_PIECE, BOARD_TOP + 0.006, BOARD.z + Z.R_LOG + 0.2);
          m.userData.j = j;
          m.scale.setScalar(0.001);
          d.root.add(m);
          d.marks.push(m);
          pop(k, m, 1, 300);
        }
        d.knife = Z.knife();
        d.knife.position.set(1.95, 0.95, BOARD.z);
        d.knife.rotation.y = 0.45;
        d.knife.scale.setScalar(0.001);
        d.root.add(d.knife);
        await pop(k, d.knife, 1, 400);
        this.ready = true;
      },
      // Pieces drift apart a little at each cut.
      spread(d) {
        const gap = 0.07;
        const cut = d.marks.map((m) => m.userData.cut);
        d.pieces.forEach((p, i) => {
          let before = 0;
          for (let j = 0; j < i; j++) if (cut[j]) before++;
          const total = cut.filter(Boolean).length;
          const x0 = p.position.x, x1 = p.userData.x0 + gap * (before - total / 2);
          d.k.tween(220, (e) => { p.position.x = x0 + (x1 - x0) * e; }, ease.out);
        });
      },
      queue(d, x, ui) {
        const left = d.marks.filter((m) => !m.userData.cut);
        if (!left.length || !this.ready) return;
        let m = left[0];
        for (const c of left) if (Math.abs(c.position.x - x) < Math.abs(m.position.x - x)) m = c;
        m.userData.cut = true;
        this.chain = this.chain.then(() => this.cut(d, m, ui));
      },
      async cut(d, m, ui) {
        const { k } = d;
        const x = m.position.x;
        await k.fly(d.knife, V(x, 0.95, BOARD.z), 200, 0.15);
        await k.tween(150, (e) => { d.knife.position.y = 0.95 - (0.95 - (BOARD_TOP + 0.155)) * e; }, easeIn);
        k.tween(200, (e) => m.scale.set(Math.max(0.001, 1 - e), 1, Math.max(0.001, 1 - e)));
        this.spread(d);
        this.cuts++;
        ui.progress(this.cuts / (Z.PIECES - 1));
        await k.tween(170, (e) => { d.knife.position.y = BOARD_TOP + 0.155 + (0.95 - BOARD_TOP - 0.155) * e; }, ease.out);
        m.visible = false;
        if (this.cuts === Z.PIECES - 1 && !this.done) { this.done = true; await this.standUp(d, ui); }
      },
      async standUp(d, ui) {
        const { k } = d;
        k.fly(d.knife, V(4.5, 0.6, BOARD.z), 500, 0.3).then(() => { d.knife.visible = false; });
        await wait(200);
        const flights = d.pieces.map(async (p, i) => {
          await wait(i * 90);
          d.root.attach(p);
          const q0 = p.quaternion.clone();
          const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.random() * Math.PI * 2, 0));
          k.tween(520, (e) => p.quaternion.slerpQuaternions(q0, q1, e), ease.back);
          await k.fly(p, V(SLOTS[i].x, BOARD_TOP + Z.H_PIECE / 2, SLOTS[i].z), 520, 0.7);
        });
        await Promise.all(flights);
        ui.next();
      },
      down(d, e, ui) {
        this.drag = { x: e.clientX, y: e.clientY, used: false };
      },
      move(d, e, ui) {
        const g = this.drag;
        if (!g) return;
        const p = pt(d, e, BOARD_TOP);
        if (d.knife && this.ready && !g.used) d.knife.position.x += (p.x - d.knife.position.x) * 0.3;
        if (!g.used && e.clientY - g.y > 28) { g.used = true; this.queue(d, p.x, ui); }
      },
      up(d, e, ui) {
        const g = this.drag;
        this.drag = null;
        if (!g || g.used) return;
        // A tap cuts at the nearest mark too.
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 14) this.queue(d, pt(d, e, BOARD_TOP).x, ui);
      },
      async skip(d, ui) {
        this.drag = null;
        while (!this.ready) await wait(100);
        for (const m of d.marks.filter((x) => !x.userData.cut)) { this.queue(d, m.position.x, ui); }
      }
    },
    {
      title: 'Sesame seeds',
      hint: 'Press and hold to shake on sesame',
      hintTilt: 'Shake the phone to sprinkle sesame',
      async start(d) {
        this.amount = 0;
        this.held = false;
        this.finished = false;
        this.rub = 0;
        this.last = 0;
        d.shaker = Z.shaker();
        d.shaker.position.set(1.7, 1.15, BOARD.z - 0.2);
        d.shaker.rotation.z = Math.PI * 0.85;
        d.shaker.scale.setScalar(0.001);
        d.root.add(d.shaker);
        await pop(d.k, d.shaker, 1, 420);
        this.ready = true;
        d.k.tickers.add(this.tick = (dt, now) => {
          if (this.held && now - this.last > 260) { this.last = now; this.sprinkle(d, 1); }
        });
      },
      // One shake: the jar jumps over a piece and a few seeds land on it.
      async sprinkle(d, strength) {
        if (this.finished || !this.ready || this.busy) return;
        this.busy = true;
        const { k } = d;
        const p = d.pieces[Math.floor(Math.random() * d.pieces.length)];
        const over = V(p.position.x + 0.25, 1.15, p.position.z - 0.1);
        await k.fly(d.shaker, over, 120, 0.05);
        k.tween(200, (e) => { d.shaker.position.y = 1.15 + Math.sin(Math.PI * 2 * e) * 0.12; d.shaker.rotation.z = Math.PI * 0.85 + Math.sin(Math.PI * 2 * e) * 0.2; }, ease.linear);
        const n = Math.round(6 + 4 * strength);
        for (let i = 0; i < n; i++) {
          const sd = Z.seed();
          const mouth = d.shaker.position.clone().add(V(-0.25, -0.1, 0));
          sd.position.copy(mouth);
          d.root.add(sd);
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Z.R_LOG * 0.8;
          const to = V(p.position.x + Math.cos(a) * r, p.position.y + Z.H_PIECE / 2 + 0.01, p.position.z + Math.sin(a) * r);
          k.fly(sd, to, 260 + Math.random() * 160, 0, easeIn).then(() => p.attach(sd));
        }
        this.amount = Math.min(1, this.amount + 0.09 * strength);
        this.ui.progress(this.amount);
        await wait(140);
        this.busy = false;
        if (this.amount >= 1) this.finish(d);
      },
      async finish(d) {
        if (this.finished) return;
        this.finished = true;
        d.k.tickers.delete(this.tick);
        await wait(400);
        await d.k.fly(d.shaker, V(4.5, 0.6, BOARD.z), 500, 0.3);
        d.shaker.visible = false;
        this.ui.next();
      },
      shake(d, strength) { this.sprinkle(d, Math.min(2, strength)); },
      down() { this.held = true; this.drag = null; },
      // Rubbing back and forth with a finger also shakes it.
      move(d, e) {
        if (!this.held) return;
        if (this.drag) this.rub += Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y);
        this.drag = { x: e.clientX, y: e.clientY };
        if (this.rub > 60) { this.rub = 0; this.sprinkle(d, 1); }
      },
      up() { this.held = false; this.drag = null; },
      async skip() { this.held = true; },
      end() { this.held = false; }
    },
    {
      title: 'Soy sauce',
      hint: 'Press and hold to pour the soy sauce',
      hintTilt: 'Tilt the phone to pour the soy sauce',
      async start(d) {
        this.tilted = 0;
        this.pour = 0;
        this.held = false;
        this.finished = false;
        addSides(d, false);
        d.leaf.scale.setScalar(0.001);
        d.wasabi.visible = false;
        d.ginger.forEach((g) => { g.visible = false; });
        d.dish.userData.sauce.position.y = 0.06;
        d.dish.scale.setScalar(0.001);
        d.bottle = Z.soyBottle();
        d.bottle.position.set(DISH.x + 0.75, 0, DISH.z - 0.4);
        d.bottle.scale.setScalar(0.001);
        d.root.add(d.bottle);
        pop(d.k, d.dish, 1.2);
        pop(d.k, d.leaf, 1);
        await pop(d.k, d.bottle, 0.9);
        d.k.tickers.add(this.tick = (dt) => this.pourTick(d, dt));
      },
      pourTick(d, dt) {
        const b = d.bottle;
        const target = this.held ? 1 : this.tilted;
        b.userData.tilt = (b.userData.tilt || 0) + (target - (b.userData.tilt || 0)) * Math.min(1, dt * 8);
        const t = b.userData.tilt;
        b.position.set(DISH.x + 0.75 - 0.45 * t, 0.75 * t, DISH.z - 0.4 + 0.2 * t);
        b.rotation.z = 1.95 * t;
        if ((this.held || this.tilted > 0.8) && t > 0.8 && this.pour < 1) {
          this.pour = Math.min(1, this.pour + dt / 1.5);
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
        const { k } = d;
        await wait(300);
        k.tickers.delete(this.tick);
        k.fly(d.bottle, V(4.5, 0, 1.2), 500, 0.2).then(() => { d.bottle.visible = false; });
        // Wasabi and pickled ginger drop onto the leaf.
        const drop = async (o, ms) => {
          const to = o.position.clone();
          o.position.set(to.x + 0.6, to.y + 1.2, to.z - 0.6);
          o.visible = true;
          await k.fly(o, to, ms, 0.2, ease.out);
          k.tween(220, (e) => { o.position.y = to.y + Math.sin(Math.PI * e) * 0.04; });
        };
        drop(d.wasabi, 420);
        for (const g of d.ginger) { await wait(110); drop(g, 380); }
        await wait(600);
        this.ui.next();
      },
      // Tip the phone either way, like tipping the bottle.
      tilt(d, t) { if (!this.finished) this.tilted = Math.min(1, Math.max(Math.abs(t.x), Math.abs(t.y)) * 1.8); },
      down() { this.held = true; },
      up() { this.held = false; },
      async skip() { this.held = true; },
      end() { this.held = false; this.tilted = 0; }
    }
  ],

  async serve(d) {
    addSticks(d);
    d.sticks.scale.setScalar(0.001);
    await pop(d.k, d.sticks, 1);
  },

  setupServed(k) {
    k.renderer.localClippingEnabled = true;
    const d = { k, strips: [], pieces: [], root: makeRoot(k) };
    d.board = Z.board();
    d.board.position.copy(BOARD);
    d.root.add(d.board);
    SLOTS.forEach((s, i) => {
      const p = Z.piece();
      p.position.set(s.x, BOARD_TOP + Z.H_PIECE / 2, s.z);
      p.rotation.y = i * 1.3;
      for (let j = 0; j < 9; j++) {
        const sd = Z.seed();
        const an = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * Z.R_LOG * 0.8;
        sd.position.set(Math.cos(an) * r, Z.H_PIECE / 2 + 0.01, Math.sin(an) * r);
        p.add(sd);
      }
      d.root.add(p);
      d.pieces.push(p);
    });
    addSides(d, true);
    addSticks(d);
    return d;
  },

  // The pieces hop into a lacquered bento box, the lid goes on, and a string ties it shut.
  async wrap(d, instant = false) {
    const { k } = d;
    const floor = Z.BOX.t + Z.H_PIECE / 2;
    if (!d.box) {
      d.box = Z.bentoBox();
      d.box.position.copy(BOARD);
      d.lid = Z.bentoLid();
      d.string = Z.bentoString();
      d.string.position.copy(BOARD);
      d.root.add(d.box, d.lid, d.string);
    }
    d.box.visible = d.lid.visible = d.string.visible = true;
    if (instant) {
      d.board.visible = false;
      d.box.scale.setScalar(1);
      d.pieces.forEach((p) => { p.position.y = floor; });
      d.lid.position.set(BOARD.x, Z.BOX.h, BOARD.z);
      d.lid.scale.setScalar(1);
      d.string.scale.setScalar(1);
      return;
    }
    d.box.scale.setScalar(0.001);
    d.lid.scale.setScalar(0.001);
    d.string.scale.setScalar(0.001);
    await Promise.all(d.pieces.map(async (p, i) => { await wait(i * 50); await k.fly(p, V(p.position.x, 1.25, p.position.z), 380, 0, ease.out); }));
    await k.tween(300, (e) => d.board.scale.setScalar(Math.max(0.001, 1 - e)));
    d.board.visible = false;
    await pop(k, d.box, 1, 450);
    await Promise.all(d.pieces.map(async (p, i) => { await wait(i * 70); await k.fly(p, V(p.position.x, floor, p.position.z), 320, 0, easeIn); }));
    d.lid.position.set(BOARD.x, 1.6, BOARD.z);
    pop(k, d.lid, 1, 350);
    await k.fly(d.lid, V(BOARD.x, Z.BOX.h, BOARD.z), 650, 0.3);
    await k.tween(500, (e) => d.string.scale.set(Math.max(0.001, e), 1, Math.max(0.001, e)), ease.back);
  },

  async unwrap(d) {
    const { k } = d;
    await k.tween(400, (e) => d.string.scale.setScalar(Math.max(0.001, 1 - e)));
    d.string.visible = false;
    await k.fly(d.lid, V(3.4, 0.2, -1.2), 700, 1.6);
    d.lid.visible = false;
  },

  // The menu picture frames the board of rolls.
  photo(d) { return d.board; },

  eatables(d) { return d.pieces.filter((x) => x.visible && !x.userData.eaten); },

  // Chopsticks pick a piece up, dip it in the soy sauce, and it is gone.
  async bite(d, p) {
    const { k } = d;
    p.userData.eaten = true;
    const sticks = d.sticks;
    const home = sticks.position.clone(), r0 = sticks.rotation.y;
    await k.fly(sticks, V(p.position.x + 0.9, p.position.y + 0.25, p.position.z), 300, 0.4);
    const lift = V(p.position.x, 1.0, p.position.z);
    k.fly(sticks, V(lift.x + 0.9, 1.25, lift.z), 260, 0);
    const q0 = p.quaternion.clone(), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.9));
    k.tween(640, (e) => p.quaternion.slerpQuaternions(q0, q1, e));
    await k.fly(p, lift, 260, 0);
    const dip = V(d.dish.position.x, 0.42, d.dish.position.z);
    k.fly(sticks, V(dip.x + 0.9, 0.75, dip.z), 380, 0.5);
    await k.fly(p, dip, 380, 0.5);
    await k.tween(160, (e) => { p.position.y = 0.42 - Math.sin(Math.PI * e) * 0.1; });
    const mouth = toLocal(k.camera.position.clone().lerp(V(0, 1, 1), 0.7));
    k.fly(sticks, mouth.clone().add(V(0.9, 0.3, 0)), 420, 0.3);
    await k.fly(p, mouth, 420, 0.3, easeIn);
    p.visible = false;
    await k.fly(sticks, home, 350, 0.3);
    sticks.rotation.y = r0;
  }
};
