// The kitchen table: renderer, light, camera framing, picking, tweens and steam.
// Everything for one dish is added to `stage` and cleared with reset().
import * as THREE from 'three';

export const ease = {
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
};

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Kitchen {
  constructor(canvas) {
    this.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xEFE6D8);
    this.scene = scene;

    scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xE2D3BE, 1.6));
    const sun = new THREE.DirectionalLight(0xFFF4E4, 2.2);
    sun.position.set(-4, 11, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    sun.shadow.radius = 6;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0xF1E9DC, roughness: 0.95 }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.12;
    table.receiveShadow = true;
    scene.add(table);

    // A round wooden table top, like the turntable at a reunion dinner.
    const wood = document.createElement('canvas');
    wood.width = wood.height = 512;
    const g = wood.getContext('2d');
    g.fillStyle = '#E2C9A0';
    g.fillRect(0, 0, 512, 512);
    for (let r = 10; r < 256; r += 10 + Math.random() * 14) {
      g.strokeStyle = `rgba(140, 96, 50, ${0.03 + Math.random() * 0.04})`;
      g.lineWidth = 1 + Math.random() * 2;
      g.beginPath();
      g.arc(256, 256, r, 0, Math.PI * 2);
      g.stroke();
    }
    const woodTex = new THREE.CanvasTexture(wood);
    woodTex.colorSpace = THREE.SRGBColorSpace;
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 0.12, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0xC9A574, roughness: 0.7 }));
    edge.position.y = -0.06;
    const top = new THREE.Mesh(new THREE.CircleGeometry(3.9, 96), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.75 }));
    top.rotation.x = -Math.PI / 2;
    top.receiveShadow = true;
    scene.add(edge, top);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.look = new THREE.Vector3(0, 0, 0);
    this.stage = new THREE.Group();
    scene.add(this.stage);

    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.tweens = [];
    this.tickers = new Set();
    this.puffTex = puffTexture();
    this.puffs = [];
    this.last = performance.now();

    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.update(dt, now);
      renderer.render(scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // Keeps the work area (about 6 by 7 units) in view on tall phones and wide screens.
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const halfW = 2.75, halfH = 3.2;
    const d = Math.max(halfW / (tan * aspect), halfH / tan) * 1.02;
    const dir = new THREE.Vector3(0, 0.8, 0.6).normalize();
    // Tall screens leave room for the step card on top and the buttons below: aim a little lower.
    this.camera.position.copy(this.look).addScaledVector(dir, d);
    this.camera.lookAt(this.look.x, this.look.y, this.look.z + (aspect < 0.8 ? -0.75 : -0.2));
    this.camera.updateProjectionMatrix();
  }

  update(dt, now) {
    for (const t of [...this.tweens]) {
      const k = Math.min(1, (now - t.start) / t.ms);
      t.step(t.ease(k), k);
      if (k >= 1) {
        this.tweens.splice(this.tweens.indexOf(t), 1);
        t.done();
      }
    }
    for (const f of this.tickers) f(dt, now);
    for (const p of this.puffs) {
      if (!p.visible) continue;
      p.userData.age += dt;
      const a = p.userData.age / p.userData.life;
      if (a >= 1) { p.visible = false; continue; }
      p.position.addScaledVector(p.userData.vel, dt);
      p.scale.setScalar(p.userData.size * (0.6 + a * 1.4));
      p.material.opacity = 0.55 * Math.sin(Math.PI * a);
    }
  }

  tween(ms, step, fn = ease.inOut) {
    return new Promise((done) => this.tweens.push({ start: performance.now(), ms: Math.max(1, ms), step, ease: fn, done }));
  }

  // Moves an object to a point along a small arc.
  async fly(obj, to, ms = 500, arc = 0.8, fn = ease.inOut) {
    const from = obj.position.clone();
    await this.tween(ms, (e) => {
      obj.position.lerpVectors(from, to, e);
      obj.position.y += Math.sin(Math.PI * e) * arc;
    }, fn);
  }

  // A puff of steam rising from a point.
  puff(at, spread = 1, size = 0.9, color = 0xFFFFFF) {
    let p = this.puffs.find((x) => !x.visible);
    if (!p) {
      p = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, transparent: true, depthWrite: false, opacity: 0 }));
      p.renderOrder = 10;
      this.scene.add(p);
      this.puffs.push(p);
    }
    p.visible = true;
    p.material.color.setHex(color);
    p.position.set(at.x + (Math.random() - 0.5) * spread, at.y, at.z + (Math.random() - 0.5) * spread);
    p.userData = { age: 0, life: 1.6 + Math.random(), size: size * (0.7 + Math.random() * 0.6), vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 1 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3) };
  }

  setPointer(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
  }

  // The first of `objects` under the pointer (or one of its children).
  pick(e, objects) {
    this.setPointer(e);
    const live = objects.filter((o) => o && o.visible);
    for (const hit of this.ray.intersectObjects(live, true)) {
      let o = hit.object;
      while (o && !live.includes(o)) o = o.parent;
      if (o) return o;
    }
    return null;
  }

  // Where the pointer meets the horizontal plane at height y.
  point(e, y = 0) {
    this.setPointer(e);
    const t = (y - this.ray.ray.origin.y) / this.ray.ray.direction.y;
    return this.ray.ray.origin.clone().addScaledVector(this.ray.ray.direction, t);
  }

  // Screen position of a world point, in CSS pixels.
  screen(v) {
    const p = v.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  }

  // A square picture of what is on the stage now, seen from above at an angle, for the menu.
  // Uses its own small renderer so the main canvas is untouched; call snapshotDone() after.
  // Frames `focus` (the main dish), or else the biggest visible thing on the stage.
  snapshot(focus = null, size = 160) {
    if (!this.snap) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.snap = { r, c, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 60) };
    }
    const { r, c, cam } = this.snap;
    // Measure only what can be seen: hidden helpers would throw the framing off.
    const part = new THREE.Box3();
    const measure = (root) => {
      const box = new THREE.Box3();
      root.traverseVisible((o) => {
        if (o.isMesh && o.geometry) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
        }
      });
      return box.isEmpty() ? null : box.getBoundingSphere(new THREE.Sphere());
    };
    this.stage.updateMatrixWorld(true);
    let sphere = focus && measure(focus);
    if (!sphere) {
      for (const c of this.stage.children) {
        if (!c.visible) continue;
        const s = measure(c);
        if (s && (!sphere || s.radius > sphere.radius)) sphere = s;
      }
    }
    if (!sphere) return null;
    const dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(15)) * 0.98;
    cam.position.copy(sphere.center).add(new THREE.Vector3(0, 0.9, 0.44).normalize().multiplyScalar(dist));
    cam.lookAt(sphere.center);
    r.render(this.scene, cam);
    return c.toDataURL('image/jpeg', 0.85);
  }

  snapshotDone() {
    if (!this.snap) return;
    this.snap.r.dispose();
    this.snap.r.forceContextLoss();
    this.snap = null;
  }

  reset() {
    this.tweens.length = 0;
    this.tickers.clear();
    for (const p of this.puffs) p.visible = false;
    for (const c of [...this.stage.children]) {
      this.stage.remove(c);
      c.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
  }
}
