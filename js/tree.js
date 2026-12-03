// Procedural fir tree: layered branch tiers of needle sprigs, string lights, a star topper,
// and the list of branch-tip "slots" where ornaments can hang.
import * as THREE from 'three';

export function createRandom(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TREE = { height: 6.0, radius: 2.35, base: 0.45 };

export function radiusAt(y) {
  const u = (y - TREE.base) / (TREE.height - TREE.base);
  return TREE.radius * Math.pow(Math.max(0, 1 - u), 0.92);
}

function sprigTexture(rr) {
  const c = document.createElement('canvas');
  // Drawn at 2x so the needles stay crisp up close.
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.lineCap = 'round';
  const stemY = 128;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 150; i++) {
      const u = i / 150;
      const x = 14 + u * 470;
      for (const side of [-1, 1]) {
        const len = (78 - 46 * u) * rr(0.75, 1.1);
        const ang = side * rr(0.75, 1.15) - 0.2 * side * u;
        const fwd = rr(0.35, 0.75);
        const ex = x + Math.cos(ang) * len * fwd + len * 0.25;
        const ey = stemY + Math.sin(ang) * len;
        const h = rr(122, 148);
        const s = rr(38, 58);
        const l = pass ? rr(20, 34) : rr(9, 18);
        g.strokeStyle = `hsl(${h} ${s}% ${l}%)`;
        g.lineWidth = rr(2.4, 3.6);
        g.beginPath();
        g.moveTo(x, stemY + rr(-3, 3));
        g.lineTo(ex, ey);
        g.stroke();
      }
    }
  }
  g.strokeStyle = '#4a3a22';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(8, stemY);
  g.lineTo(500, stemY);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,240,200,1)');
  gr.addColorStop(0.18, 'rgba(255,214,140,0.85)');
  gr.addColorStop(0.45, 'rgba(255,180,90,0.22)');
  gr.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function starShape(ro, ri) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? ri : ro;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

/**
 * Builds the tree. quality < 1 thins the foliage for phones.
 * Returns the group, the ornament slots (in tree-local space) and a per-frame update.
 */
export function buildTree({ quality = 1 } = {}) {
  const rand = createRandom(20261202);
  const rr = (a, b) => a + (b - a) * rand();
  const { height: H, radius: R, base: BASE } = TREE;
  const group = new THREE.Group();

  const sprigGeo = new THREE.PlaneGeometry(1, 0.5);
  sprigGeo.translate(0.5, 0, 0);
  const sprigMat = new THREE.MeshStandardMaterial({
    map: sprigTexture(rr),
    alphaTest: 0.45,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0
  });
  // Close-ups cut a hole through the needles in front of the ornament being looked at
  // (scene.js sets these each frame). The hole is a cone from the camera to the ornament,
  // so it covers the same circle on screen however far away the needles are.
  const focus = { center: { value: new THREE.Vector3() }, radius: { value: 0 } };
  sprigMat.onBeforeCompile = (sh) => {
    sh.uniforms.uFocus = focus.center;
    sh.uniforms.uFocusR = focus.radius;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFocusWP;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 fwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fwp = instanceMatrix * fwp;
        #endif
        vFocusWP = (modelMatrix * fwp).xyz;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFocusWP;\nuniform vec3 uFocus;\nuniform float uFocusR;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uFocusR > 0.0) {
          vec3 axis = uFocus - cameraPosition;
          float len = length(axis);
          vec3 dir = axis / len;
          vec3 rel = vFocusWP - cameraPosition;
          float along = dot(rel, dir);
          if (along < len && length(rel - dir * along) < uFocusR * along / len) discard;
        }`
      );
  };

  const up = new THREE.Vector3(0, 1, 0);
  const sprigs = [];
  const tips = [];
  const q = new THREE.Quaternion();
  const roll = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);

  function addSprig(pos, dir, size, rollAngle, shade, skip = false) {
    const x = dir.clone().normalize();
    const z = new THREE.Vector3().crossVectors(x, up);
    if (z.lengthSq() < 1e-4) z.set(1, 0, 0);
    z.normalize();
    const y = new THREE.Vector3().crossVectors(z, x).normalize();
    q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    q.multiply(roll.setFromAxisAngle(xAxis, Math.PI / 2 + rollAngle));
    sprigs.push({ m: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(size, size, size)), shade, skip });
  }

  const golden = Math.PI * (3 - Math.sqrt(5));
  // The branch layout (and so every ornament spot) must be identical on every device, because
  // spots are shared by number. Quality only thins the extra sprigs, using its own random stream.
  const thin = createRandom(77);
  const step = 0.075;
  let k = 0;
  for (let y = BASE + 0.1; y < H - 0.25; y += step) {
    const tier = 0.34;
    const ph = ((y - BASE) % tier) / tier;
    const rad = radiusAt(y) * (0.8 + 0.2 * ph);
    const count = Math.max(4, Math.round(5 + (7 * rad) / R));
    for (let b = 0; b < count; b++, k++) {
      const theta = k * golden + rr(-0.2, 0.2);
      const L = rad * rr(0.88, 1.08) + 0.12;
      const droop = 0.12 + 0.2 * (rad / R) + 0.12 * (1 - ph);
      const dir = new THREE.Vector3(Math.cos(theta), -droop, Math.sin(theta)).normalize();
      const origin = new THREE.Vector3(0, y, 0);
      const curl = L * 0.16;
      const pointAt = (t) =>
        origin.clone().addScaledVector(dir, L * t).add(new THREE.Vector3(0, curl * t * t, 0));
      const n = Math.max(3, Math.ceil(L / 0.11));
      for (let i = 0; i < n; i++) {
        const t = 0.22 + 0.78 * (i / (n - 1));
        const p = pointAt(t);
        const tan = pointAt(Math.min(1, t + 0.02)).sub(pointAt(Math.max(0, t - 0.02)));
        const size = (0.32 + 0.2 * t) * rr(0.85, 1.15) * (0.75 + (0.35 * rad) / R);
        const shade = (0.32 + 0.55 * t) * (0.75 + 0.35 * ph);
        const side = new THREE.Vector3().crossVectors(tan, up).normalize();
        addSprig(p, tan.clone().addScaledVector(side, rr(-0.15, 0.15)), size, rr(-0.22, 0.22), shade);
        for (const s of [-1, 1]) {
          const d = tan
            .clone()
            .normalize()
            .addScaledVector(side, s * rr(0.6, 1.1))
            .add(new THREE.Vector3(0, rr(-0.25, 0.1), 0));
          addSprig(p, d, size * rr(0.7, 0.95), rr(-0.25, 0.25), shade * 0.92);
          if (rand() < 0.5) {
            const d2 = tan
              .clone()
              .normalize()
              .addScaledVector(side, s * rr(0.3, 0.6))
              .add(new THREE.Vector3(0, rr(-0.45, -0.2), 0));
            const s2 = size * rr(0.6, 0.85);
            const r2 = rr(-0.3, 0.3);
            addSprig(p, d2, s2, r2, shade * 0.7, thin() >= quality);
          }
        }
      }
      tips.push({ p: pointAt(1), theta, L, y });
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = i * golden;
    addSprig(
      new THREE.Vector3(0, H - 0.62 + i * 0.012, 0),
      new THREE.Vector3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55),
      0.32,
      rr(-0.5, 0.5),
      1
    );
  }

  // No needles may reach the star: sprigs near the trunk that would poke up past its lowest
  // point are shrunk to end just below it. Only sizes change, so the layout stays the same.
  const STAR_CLEAR = H + 0.05 - 0.3;
  const sPos = new THREE.Vector3();
  const sQuat = new THREE.Quaternion();
  const sScale = new THREE.Vector3();
  const corner = new THREE.Vector3();
  function fitBelowStar(m) {
    m.decompose(sPos, sQuat, sScale);
    if (Math.hypot(sPos.x, sPos.z) > 0.7) return;
    let rise = 0;
    for (const [cx, cy] of [[0, 0.25], [0, -0.25], [1, 0.25], [1, -0.25]]) {
      rise = Math.max(rise, corner.set(cx, cy, 0).applyQuaternion(sQuat).y * sScale.x);
    }
    if (sPos.y + rise <= STAR_CLEAR) return;
    const room = STAR_CLEAR - sPos.y;
    const k = room > 0 ? room / rise : 0.05;
    m.compose(sPos, sQuat, sScale.multiplyScalar(Math.max(0.05, k)));
  }

  // Skipped sprigs still draw their random numbers, so everything after this
  // (lights and ornament spots) comes out the same on every device.
  const foliage = new THREE.InstancedMesh(sprigGeo, sprigMat, sprigs.filter((s) => !s.skip).length);
  const col = new THREE.Color();
  let fi = 0;
  for (const s of sprigs) {
    col.setRGB(s.shade * rr(0.85, 1.05), s.shade * rr(0.95, 1.08), s.shade * rr(0.85, 1.0));
    if (s.skip) continue;
    fitBelowStar(s.m);
    foliage.setMatrixAt(fi, s.m);
    foliage.setColorAt(fi, col);
    fi++;
  }
  foliage.raycast = () => {};
  group.add(foliage);

  const coreH = H - BASE - 0.3;
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(R * 0.72, coreH, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x0a1a10, roughness: 1, side: THREE.DoubleSide })
  );
  core.position.y = BASE + coreH / 2;
  group.add(core);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.16, H, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b2616, roughness: 0.9 })
  );
  trunk.position.y = H / 2 - 0.25;
  group.add(trunk);

  // String lights.
  const N = 380; // fixed on every device so the random sequence (and the spots) match
  const bulbPos = [];
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const y = BASE + 0.25 + u * (H - BASE - 0.75);
    const a = u * Math.PI * 2 * 16 + rr(-0.15, 0.15);
    const r = radiusAt(y) * rr(0.92, 1.04) + 0.1;
    bulbPos.push(new THREE.Vector3(Math.cos(a) * r, y + rr(-0.05, 0.05), Math.sin(a) * r));
  }
  const bulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.0, 0.78, 0.45).multiplyScalar(2.4),
    toneMapped: false
  });
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 12, 8), bulbMat, N);
  const m = new THREE.Matrix4();
  bulbPos.forEach((p, i) => bulbs.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)));
  group.add(bulbs);
  const halo = glowTexture();
  const glow = new THREE.Points(
    new THREE.BufferGeometry().setFromPoints(bulbPos),
    new THREE.PointsMaterial({
      map: halo,
      size: 0.4,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    })
  );
  glow.raycast = () => {};
  group.add(glow);

  // Star topper.
  const topGeo = new THREE.ExtrudeGeometry(starShape(0.3, 0.13), {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 3
  });
  topGeo.center();
  const topper = new THREE.Mesh(
    topGeo,
    new THREE.MeshPhysicalMaterial({
      color: 0xe2c27a,
      metalness: 1,
      roughness: 0.22,
      emissive: 0xffc060,
      emissiveIntensity: 0.45
    })
  );
  topper.position.y = H + 0.05;
  group.add(topper);
  const topGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, opacity: 0.5, toneMapped: false })
  );
  topGlow.scale.set(1.6, 1.6, 1);
  topGlow.position.copy(topper.position);
  topGlow.raycast = () => {};
  group.add(topGlow);

  // Ornament slots: outer branch tips, spaced apart, in a fixed order.
  const candidates = tips
    .filter((t) => t.y > BASE + 0.3 && t.y < H - 0.65 && t.L > 0.3)
    .map((t) => ({ t, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.t);
  const chosen = [];
  const minD2 = 0.3 * 0.3;
  for (const t of candidates) {
    if (chosen.every((c) => c.p.distanceToSquared(t.p) > minD2)) chosen.push(t);
  }
  chosen.sort((a, b) => b.y - a.y || a.theta - b.theta);
  const slots = chosen.map((t, index) => ({
    index,
    theta: t.theta,
    position: t.p
      .clone()
      .add(new THREE.Vector3(Math.cos(t.theta) * 0.06, -0.04, Math.sin(t.theta) * 0.06))
  }));

  function update(time, glowScale = 1) {
    glow.material.opacity = (0.56 + Math.sin(time * 2.2) * 0.06) * glowScale;
    topper.rotation.y = Math.sin(time * 0.6) * 0.25;
  }

  return { group, slots, update, focus };
}
