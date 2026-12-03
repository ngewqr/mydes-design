// A small turntable that shows one ornament up close, used in the editor and for picker thumbnails.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildOrnament, disposeObject } from './ornaments.js';

export class OrnamentPreview {
  constructor(canvas, { year } = {}) {
    this.year = year;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(this.renderer), 0.04).texture;
    this.scene.environmentIntensity = 0.6;
    const key = new THREE.DirectionalLight(0xffe7c4, 2.2);
    key.position.set(2, 3, 4);
    this.scene.add(key, new THREE.HemisphereLight(0xbfcfff, 0x302018, 0.6));
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    this.camera.position.set(0, -0.15, 1.05);
    this.camera.lookAt(0, -0.15, 0);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.object = null;
    this.spin = true;
    this.angle = 0;
    this.running = false;
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || 240;
    const h = c.clientHeight || 240;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  show(kind, spec, image) {
    if (this.object) {
      this.pivot.remove(this.object);
      disposeObject(this.object);
    }
    this.object = buildOrnament(kind, spec, { image, year: this.year });
    const box = new THREE.Box3().setFromObject(this.object);
    const center = box.getCenter(new THREE.Vector3());
    this.object.position.set(-center.x, -0.15 - center.y, 0);
    this.pivot.add(this.object);
    return this.object;
  }

  refreshTexture() {
    if (this.object && this.object.userData.liveTexture) this.object.userData.liveTexture.needsUpdate = true;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    let last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = (now - last) / 1000;
      last = now;
      this.angle = this.spin ? this.angle + dt * 0.5 : this.angle * 0.9;
      this.pivot.rotation.y = Math.sin(this.angle) * 0.6;
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
  }

  // Renders one still image of an ornament (for the picker cards).
  async snapshot(kind, spec, image, size = 320, settle = 150) {
    const c = this.renderer.domElement;
    this.renderer.setSize(size, size, false);
    this.camera.aspect = 1;
    this.camera.updateProjectionMatrix();
    this.show(kind, spec, image);
    this.pivot.rotation.y = 0.35;
    await new Promise((r) => setTimeout(r, settle));
    this.renderer.render(this.scene, this.camera);
    return c.toDataURL('image/png');
  }
}
