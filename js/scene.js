// The live 3D view: renderer, bloom, the tree, its ornaments, slot markers and camera control.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTree, TREE, glowTexture } from './tree.js';
import { buildRoom } from './room.js';
import { buildOrnament, disposeObject } from './ornaments.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(15,21,38,0.55)';
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#FFFFFF';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(64, 64, 46, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(64, 42);
  g.lineTo(64, 86);
  g.moveTo(42, 64);
  g.lineTo(86, 64);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TreeScene {
  constructor(container, { onOrnamentTap, onSlotTap, quality = 1, year, city } = {}) {
    this.container = container;
    this.onOrnamentTap = onOrnamentTap || (() => {});
    this.onSlotTap = onSlotTap || (() => {});
    this.year = year;
    this.records = new Map();
    this.mode = 'view';

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Render at the screen's full sharpness (up to 2x); phones used to be capped at 1.5x, which looked soft.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1526);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
    scene.environmentIntensity = 0.22;
    this.scene = scene;

    scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x2a1a10, 0.3));
    const key = new THREE.DirectionalLight(0xffe2b8, 1.25);
    key.position.set(3, 7, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x6f86ff, 0.9);
    rim.position.set(-6, 5, -6);
    scene.add(rim);
    for (const [x, y, z] of [[0, 1.4, 0.6], [0.5, 2.8, 0.4], [-0.4, 4.1, 0.3], [0, 2, -0.6]]) {
      const p = new THREE.PointLight(0xffb866, 3.5, 3.2, 1.6);
      p.position.set(x, y, z);
      scene.add(p);
    }
    const front = new THREE.PointLight(0xffd9a0, 2.2, 9, 1.4);
    front.position.set(0, 3, 4.5);
    scene.add(front);

    this.room = buildRoom(city);
    scene.add(this.room.group);
    const tree = buildTree({ quality });
    this.tree = tree;
    this.treeGroup = new THREE.Group();
    this.treeGroup.add(tree.group);
    scene.add(this.treeGroup);
    this.slots = tree.slots;

    this.ornamentGroup = new THREE.Group();
    this.treeGroup.add(this.ornamentGroup);
    this.markerGroup = new THREE.Group();
    this.treeGroup.add(this.markerGroup);
    this.ringTex = ringTexture();
    this.ghost = null;

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    this.zoom = 0;
    this.zoomTarget = 0;
    this.focusY = 3.05;
    this.focusYTarget = 3.05;
    this.yaw = 0.35;
    this.yawVelocity = 0;
    this.yawTween = null;
    this.closeup = 0; // 0..1, eases toward closeupTarget
    this.closeupTarget = 0;
    this.closeSlot = null;
    this.zoomBeforeCloseup = 0;

    // The post-processing chain renders off-screen, which skips the canvas's own antialiasing.
    // A multisampled target restores smooth edges on needles and ornaments.
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.3, 0.88);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    this.composer = composer;

    this.raycaster = new THREE.Raycaster();
    this.clock = new THREE.Clock();
    this.bindInput();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(container);
    renderer.setAnimationLoop(() => this.frame());
  }

  setCity(city) {
    this.room.setCity(city);
  }

  // ---------- Camera ----------
  fitDistance() {
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const tan = Math.tan(vFov / 2);
    const h = TREE.height + 1.3;
    const w = TREE.radius * 2 + 0.6;
    return Math.max(h / 2 / tan, w / 2 / (tan * this.camera.aspect)) + 2.2;
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setZoom(level) {
    this.zoomTarget = THREE.MathUtils.clamp(level, 0, 1);
    if (this.zoomTarget === 0) this.focusYTarget = 3.05;
  }

  updateCamera(dt) {
    const k = 1 - Math.pow(0.0015, dt);
    this.zoom += (this.zoomTarget - this.zoom) * k;
    this.focusY += (this.focusYTarget - this.focusY) * k;
    const far = this.fitDistance();
    const near = Math.max(3.2, far * 0.38);
    this.closeup += (this.closeupTarget - this.closeup) * k;
    let dist = THREE.MathUtils.lerp(far, near, this.zoom);
    const ty = THREE.MathUtils.lerp(3.05, this.focusY, this.zoom);
    let camY = ty + 0.35 + 0.4 * (1 - this.zoom);
    let lookY = ty;
    let nearClip = 0.1;
    if (this.closeSlot && this.closeup > 0.001) {
      // Close-up: stop just in front of the ornament, and aim a little below it so it sits in the
      // upper part of the screen, clear of the note card.
      const p = this.closeSlot.position;
      const c = this.closeup;
      const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      // Far enough that the ornament fills about half the screen width on a phone, or 40% of the height on desktop.
      const d = THREE.MathUtils.clamp(Math.max(1.2, 0.8 / this.camera.aspect), 1.2, 2.0);
      const bodyY = p.y - 0.3; // ornaments hang below their branch tip
      dist = THREE.MathUtils.lerp(dist, Math.hypot(p.x, p.z) + d, c);
      camY = THREE.MathUtils.lerp(camY, bodyY + 0.05, c);
      // Aim below the ornament so it sits in the upper third, clear of the note card.
      lookY = THREE.MathUtils.lerp(lookY, bodyY - 0.42 * d * tan, c);
      // Needles and lights between the camera and the ornament would cover it, so the close-up
      // moves the near clipping plane up to just in front of the ornament.
      nearClip = THREE.MathUtils.lerp(0.1, d - 0.26, c * c);
    }
    // Clear the needles in front of the ornament in close-up.
    const focus = this.tree.focus;
    if (this.closeSlot && this.closeup > 0.02) {
      const p = this.closeSlot.position;
      this.treeGroup.updateMatrixWorld();
      focus.center.value.set(p.x, p.y - 0.3, p.z).applyMatrix4(this.treeGroup.matrixWorld);
      focus.radius.value = 0.2 * this.closeup;
    } else focus.radius.value = 0;
    if (Math.abs(this.camera.near - nearClip) > 1e-4) {
      this.camera.near = nearClip;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(0, camY, dist);
    this.camera.lookAt(0, lookY, 0);
  }

  // Flies the camera up close to an ornament.
  focusOrnament(record) {
    const slot = this.slots[record.slot];
    if (!slot) return;
    if (this.closeupTarget === 0) this.zoomBeforeCloseup = this.zoomTarget;
    this.closeSlot = slot;
    this.closeupTarget = 1;
    this.faceSlot(slot, { zoom: 1 });
  }

  // Leaves the close-up. restore=true goes back to the zoom level from before it.
  endCloseup({ restore = true } = {}) {
    if (this.closeupTarget === 0) return;
    this.closeupTarget = 0;
    if (restore) this.setZoom(this.zoomBeforeCloseup);
  }

  // Turns the tree so the given slot faces the camera.
  faceSlot(slot, { zoom = 0.75 } = {}) {
    // rotation.y = yaw sends tree-local angle theta to world angle theta - yaw; the camera sits at +Z (angle PI/2).
    const target = slot.theta - Math.PI / 2;
    let delta = target - this.yaw;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.yawTween = { from: this.yaw, to: this.yaw + delta, t: 0 };
    this.yawVelocity = 0;
    this.focusYTarget = THREE.MathUtils.clamp(slot.position.y, 1, 5.2);
    this.setZoom(zoom);
  }

  // ---------- Ornaments ----------
  addOrnament(record, { animate = false } = {}) {
    if (this.records.has(record.id)) return;
    const slot = this.slots[record.slot];
    if (!slot) return;
    let obj = buildOrnament(record.kind, record.spec || {}, { image: record.image_url, year: this.year });
    if (record.kind === 'globe') {
      // Snow globes hang a size up so the photo inside reads from a distance.
      const inner = obj;
      inner.scale.setScalar(1.25);
      obj = new THREE.Group();
      obj.add(inner);
    }
    this.place(obj, slot);
    obj.userData.record = record;
    // Points (snow-globe flakes) and lines (hanging threads) are hit-tested with a 1-unit margin,
    // which made them catch taps meant for other ornaments. Only solid parts take taps.
    obj.traverse((o) => {
      if (o.isPoints || o.isLine) o.raycast = () => {};
    });
    obj.userData.phase = Math.random() * Math.PI * 2;
    if (animate) {
      obj.userData.born = this.clock.elapsedTime;
      obj.scale.setScalar(0.001);
    }
    this.ornamentGroup.add(obj);
    this.records.set(record.id, obj);
  }

  removeOrnament(id) {
    const obj = this.records.get(id);
    if (!obj) return;
    this.ornamentGroup.remove(obj);
    disposeObject(obj);
    this.records.delete(id);
  }

  place(obj, slot) {
    obj.position.copy(slot.position);
    obj.rotation.set(0, Math.atan2(Math.cos(slot.theta), Math.sin(slot.theta)), 0);
  }

  takenSlots() {
    return new Set([...this.records.values()].map((o) => o.userData.record.slot));
  }

  freeSlots() {
    const taken = this.takenSlots();
    return this.slots.filter((s) => !taken.has(s.index));
  }

  // ---------- Placement mode ----------
  showSlots(build) {
    this.hideSlots();
    this.mode = 'place';
    this.ghostBuild = build;
    const mat = new THREE.SpriteMaterial({ map: this.ringTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0.92 });
    for (const slot of this.freeSlots()) {
      const s = new THREE.Sprite(mat);
      s.position.copy(slot.position).add(new THREE.Vector3(Math.cos(slot.theta) * 0.08, -0.14, Math.sin(slot.theta) * 0.08));
      s.scale.setScalar(0.16);
      s.userData.slot = slot;
      s.renderOrder = 5;
      this.markerGroup.add(s);
    }
  }

  frontmostFreeSlot() {
    const free = this.freeSlots();
    if (!free.length) return null;
    const camDir = new THREE.Vector3(Math.sin(-this.yaw), 0, Math.cos(-this.yaw));
    let best = null;
    let bestScore = -Infinity;
    for (const s of free) {
      const p = s.position;
      const score = (p.x * camDir.x + p.z * camDir.z) / (Math.hypot(p.x, p.z) || 1) - Math.abs(p.y - 3) * 0.12;
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  selectSlot(slot) {
    if (this.ghost) {
      this.treeGroup.remove(this.ghost);
      disposeObject(this.ghost);
      this.ghost = null;
    }
    this.selectedSlot = slot;
    if (!slot || !this.ghostBuild) return;
    this.ghost = this.ghostBuild();
    this.place(this.ghost, slot);
    this.ghost.userData.phase = 0;
    this.treeGroup.add(this.ghost);
  }

  hideSlots() {
    this.mode = 'view';
    this.markerGroup.clear();
    if (this.ghost) {
      this.treeGroup.remove(this.ghost);
      disposeObject(this.ghost);
      this.ghost = null;
    }
    this.selectedSlot = null;
    this.ghostBuild = null;
  }

  // ---------- Input ----------
  bindInput() {
    const el = this.renderer.domElement;
    const pointers = new Map();
    let start = null;
    let pinch = null;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) start = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.zoomTarget };
      }
      this.yawTween = null;
    });
    el.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinch) {
        this.endCloseup({ restore: false });
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.setZoom(pinch.z + (d - pinch.d) / 300);
        return;
      }
      if (start) start.moved += Math.abs(dx) + Math.abs(dy);
      if (start && start.moved > 8) this.endCloseup({ restore: false });
      this.yaw += dx * 0.008;
      this.yawVelocity = dx * 0.008;
      if (this.zoom > 0.25) {
        this.focusYTarget = THREE.MathUtils.clamp(this.focusYTarget + dy * 0.006, 0.9, 5.3);
      }
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (start && pointers.size === 0) {
        if (start.moved < 8 && performance.now() - start.t < 500) this.tap(e.clientX, e.clientY);
        start = null;
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.endCloseup({ restore: false });
        this.setZoom(this.zoomTarget - e.deltaY * 0.0012);
      },
      { passive: false }
    );
  }

  tap(x, y) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.mode === 'place') {
      // Pick the nearest visible spot within a fingertip of the tap.
      let best = null;
      let bestD = 40;
      const v = new THREE.Vector3();
      for (const m of this.markerGroup.children) {
        if (!m.visible) continue;
        m.getWorldPosition(v).project(this.camera);
        const sx = rect.left + ((v.x + 1) / 2) * rect.width;
        const sy = rect.top + ((1 - v.y) / 2) * rect.height;
        const d = Math.hypot(sx - x, sy - y);
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
      if (best) {
        this.selectSlot(best.userData.slot);
        this.onSlotTap(best.userData.slot);
      }
      return;
    }
    const hit = this.raycaster.intersectObjects(this.ornamentGroup.children, true)[0];
    let o = hit ? hit.object : this.nearestOrnament(x, y, rect);
    while (o && !o.userData.record) o = o.parent;
    if (o) this.onOrnamentTap(o.userData.record);
    else this.endCloseup();
  }

  // Ornaments are small, so a tap close to one counts: the nearest front-facing ornament
  // within a fingertip (about 30px) of the tap.
  nearestOrnament(x, y, rect) {
    let best = null;
    let bestD = 30;
    const v = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const radial = new THREE.Vector3();
    for (const o of this.ornamentGroup.children) {
      o.getWorldPosition(v);
      v.y -= 0.15; // the body hangs below the hook
      radial.set(v.x, 0, v.z);
      toCam.copy(this.camera.position).sub(v).setY(0);
      if (radial.lengthSq() > 1e-6 && radial.normalize().dot(toCam.normalize()) < 0.2) continue;
      v.project(this.camera);
      const d = Math.hypot(rect.left + ((v.x + 1) / 2) * rect.width - x, rect.top + ((1 - v.y) / 2) * rect.height - y);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  // ---------- Loop ----------
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    const time = this.clock.elapsedTime;
    if (this.yawTween) {
      this.yawTween.t = Math.min(1, this.yawTween.t + dt / 0.9);
      this.yaw = THREE.MathUtils.lerp(this.yawTween.from, this.yawTween.to, ease(this.yawTween.t));
      if (this.yawTween.t >= 1) this.yawTween = null;
    } else {
      this.yaw += this.yawVelocity;
      this.yawVelocity *= Math.pow(0.04, dt);
      if (this.mode === 'view' && this.zoom < 0.05 && Math.abs(this.yawVelocity) < 1e-4) this.yaw += dt * 0.04;
    }
    this.treeGroup.rotation.y = this.yaw;
    this.updateCamera(dt);
    this.tree.update(time, 1 - this.zoom * 0.55);

    for (const o of this.ornamentGroup.children) {
      o.rotation.z = Math.sin(time * 1.3 + o.userData.phase) * 0.035;
      if (o.userData.born !== undefined) {
        const t = Math.min(1, (time - o.userData.born) / 0.8);
        const s = 1 + Math.sin(t * Math.PI) * 0.25;
        o.scale.setScalar(Math.max(0.001, t * s));
        if (t >= 1) {
          o.scale.setScalar(1);
          delete o.userData.born;
        }
      }
    }
    // Only offer spots on the side of the tree facing the camera.
    const pulse = 0.22 + Math.sin(time * 3) * 0.02;
    const wp = new THREE.Vector3();
    for (const m of this.markerGroup.children) {
      m.getWorldPosition(wp);
      const facing = wp.z / (Math.hypot(wp.x, wp.z) || 1);
      m.visible = facing > 0.35 && m.userData.slot !== this.selectedSlot;
      m.scale.setScalar(pulse);
    }
    if (this.ghost) this.ghost.rotation.z = Math.sin(time * 2) * 0.05;
    this.composer.render();
  }
}

export { glowTexture };
