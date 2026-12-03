// Builds the 3D ornaments. Every ornament's origin is its hanging point:
// it hangs down along -Y and its decorated face looks along +Z.
import * as THREE from 'three';
import { starShape } from './tree.js';

export const PALETTE = {
  bauble: [
    ['Berry red', '#A8262E'], ['Pine', '#24563C'], ['Navy', '#1E2A5A'], ['Gold', '#D9B45E'], ['Ivory', '#EDE6D6'],
    ['Rose', '#E3A3AC'], ['Plum', '#5A2350'], ['Sky', '#AFCFE6'], ['Cocoa', '#5C3A26'], ['Silver', '#B9BEC8'], ['Orange', '#E0702A']
  ],
  ribbon: [['Red', '#A8262E'], ['Gold', '#C9A24E'], ['Ivory', '#EDE6D6'], ['Green', '#24563C'], ['Navy', '#1E2A5A'], ['Rose', '#E3A3AC'], ['Orange', '#E0702A']],
  brush: [
    ['White', '#FFFFFF'], ['Gold', '#E9D29A'], ['Red', '#C42A33'], ['Green', '#2F6B48'],
    ['Navy', '#1E2A5A'], ['Black', '#1A1A1A'], ['Pink', '#E7A9B3'], ['Sky', '#AFCFE6'], ['Orange', '#F08A3C']
  ],
  disc: [['Navy', '#1E2A5A'], ['Berry red', '#A8262E'], ['Pine', '#24563C'], ['Plum', '#5A2350'], ['Ivory', '#EDE6D6'], ['Orange', '#E0702A']],
  base: [['Pine', '#24563C'], ['Berry red', '#A8262E'], ['Navy', '#1E2A5A'], ['Ivory', '#EDE6D6'], ['Orange', '#E0702A']],
  shape: [
    ['Gold', '#D9B45E'], ['Berry red', '#B3202A'], ['Rose', '#E3A3AC'], ['Ivory', '#EDE6D6'],
    ['Pine', '#24563C'], ['Navy', '#1E2A5A'], ['Silver', '#B9BEC8'], ['Gingerbread', '#A5652F'], ['Orange', '#E0702A']
  ]
};

export const SHAPES = [
  ['star', 'Star'], ['heart', 'Heart'], ['gingerbread', 'Gingerbread'], ['cane', 'Candy cane'], ['bell', 'Bell']
];

export const KIND_LABEL = { bauble: 'Painted bauble', globe: 'Photo snow globe', name: 'Name ornament', shape: 'Shape' };

export function defaultSpec(kind) {
  switch (kind) {
    case 'bauble': return { color: '#A8262E', finish: 'shiny', ribbon: '#C9A24E', cap: 'gold' };
    case 'globe': return { base: '#24563C', cap: 'gold' };
    case 'name': return { name: '', disc: '#1E2A5A', metal: 'gold' };
    case 'shape': return { shape: 'star', color: '#D9B45E', finish: 'shiny' };
    default: return {};
  }
}

// ---------- Shared resources ----------
const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');
const textureCache = new Map();
export function loadTexture(url) {
  if (!url) return Promise.resolve(null);
  if (!textureCache.has(url)) {
    textureCache.set(
      url,
      new Promise((resolve) => {
        loader.load(
          url,
          (t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.anisotropy = 16;
            resolve(t);
          },
          undefined,
          () => resolve(null)
        );
      })
    );
  }
  return textureCache.get(url);
}

let sparkleMap = null;
function sparkle() {
  if (sparkleMap) return sparkleMap;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = 128 + (Math.random() - 0.5) * 200;
    img.data[i + 1] = 128 + (Math.random() - 0.5) * 200;
    img.data[i + 2] = 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  sparkleMap = new THREE.CanvasTexture(c);
  sparkleMap.anisotropy = 8;
  sparkleMap.wrapS = sparkleMap.wrapT = THREE.RepeatWrapping;
  sparkleMap.repeat.set(3, 3);
  return sparkleMap;
}

const metalColor = (metal) => (metal === 'silver' ? 0xc9ced8 : 0xd9b45e);
const metalMaterial = (metal) =>
  new THREE.MeshPhysicalMaterial({ color: metalColor(metal), metalness: 1, roughness: 0.28, clearcoat: 0.4 });

function finishMaterial(color, finish) {
  const base = { color: new THREE.Color(color) };
  if (finish === 'matte') return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0, roughness: 0.62 });
  if (finish === 'glitter')
    return new THREE.MeshPhysicalMaterial({
      ...base,
      metalness: 0.75,
      roughness: 0.34,
      normalMap: sparkle(),
      normalScale: new THREE.Vector2(0.9, 0.9),
      clearcoat: 0.3
    });
  return new THREE.MeshPhysicalMaterial({ ...base, metalness: 0.25, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 });
}

const R_BALL = 0.11;
let paintSphere = null;
// A sphere whose front hemisphere is mapped flat (orthographically) onto the texture, so
// a drawing made on a circle appears on the front of the bauble as painted. The back
// samples the texture's corner, which holds the plain bauble colour.
function paintedSphereGeometry() {
  if (paintSphere) return paintSphere;
  const g = new THREE.SphereGeometry(R_BALL, 72, 48);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z >= -0.002) uv.setXY(i, x / (2 * R_BALL) + 0.5, y / (2 * R_BALL) + 0.5);
    else uv.setXY(i, 0.01, 0.01);
  }
  uv.needsUpdate = true;
  paintSphere = g;
  return g;
}

function hook(group, length, metal = 'gold') {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -length, 0)]),
    new THREE.LineBasicMaterial({ color: metalColor(metal) })
  );
  group.add(line);
}

function ribbonLoop(group, y, color) {
  const loop = new THREE.Mesh(
    new THREE.TorusGeometry(0.024, 0.006, 12, 40),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.5 })
  );
  loop.position.y = y;
  group.add(loop);
}

function cap(group, y, metal) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.045, 32), metalMaterial(metal));
  c.position.y = y;
  group.add(c);
}

// ---------- Name ornament face ----------
export async function nameFaceCanvas(name, disc, metal, year) {
  try {
    await Promise.all([document.fonts.load('64px "Great Vibes"'), document.fonts.load('34px Urbanist')]);
  } catch (e) { /* the fallback font is acceptable */ }
  const c = document.createElement('canvas');
  // Drawn at 1024px (2x) so the lettering stays sharp when you zoom in.
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.scale(2, 2);
  let ink = metal === 'silver' ? '#D7DBE3' : '#E9D29A';
  if (disc === '#EDE6D6') ink = metal === 'silver' ? '#6E7480' : '#9A7A2E';
  g.fillStyle = disc;
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = ink;
  g.lineWidth = 8;
  g.beginPath();
  g.arc(256, 256, 226, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (name || '').trim() || 'Your name';
  let size = 150;
  g.font = `${size}px "Great Vibes", "Brush Script MT", cursive`;
  while (g.measureText(text).width > 380 && size > 50) {
    size -= 6;
    g.font = `${size}px "Great Vibes", "Brush Script MT", cursive`;
  }
  g.fillText(text, 256, 236);
  g.font = '34px Urbanist, system-ui, sans-serif';
  g.fillText(String(year).split('').join(' '), 256, 352);
  return c;
}

// ---------- Shapes ----------
function heartShape(k) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9 * k);
  s.bezierCurveTo(-0.2 * k, -0.6 * k, -1 * k, -0.2 * k, -1 * k, 0.3 * k);
  s.bezierCurveTo(-1 * k, 0.8 * k, -0.35 * k, 1 * k, 0, 0.55 * k);
  s.bezierCurveTo(0.35 * k, 1 * k, 1 * k, 0.8 * k, 1 * k, 0.3 * k);
  s.bezierCurveTo(1 * k, -0.2 * k, 0.2 * k, -0.6 * k, 0, -0.9 * k);
  return s;
}

function gingerbreadShape() {
  const s = new THREE.Shape();
  const pts = [
    [-0.03, 0.045], [-0.1, 0.03], [-0.115, 0.0], [-0.1, -0.022], [-0.045, -0.005],
    [-0.065, -0.1], [-0.052, -0.135], [-0.02, -0.125], [0, -0.065],
    [0.02, -0.125], [0.052, -0.135], [0.065, -0.1], [0.045, -0.005],
    [0.1, -0.022], [0.115, 0.0], [0.1, 0.03], [0.03, 0.045]
  ];
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.absarc(0, 0.09, 0.054, -0.98, Math.PI + 0.98, false);
  s.closePath();
  return s;
}

function stripeTexture(color) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.fillStyle = '#F7F2EA';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = color;
  for (let x = -64; x < 320; x += 48) {
    g.beginPath();
    g.moveTo(x, 64);
    g.lineTo(x + 20, 64);
    g.lineTo(x + 52, 0);
    g.lineTo(x + 32, 0);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  return t;
}

const extrudeOpts = { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 6, curveSegments: 32 };

function buildShape(group, spec) {
  const color = spec.color || '#D9B45E';
  const mat = finishMaterial(color, spec.finish);
  const top = -0.035;
  switch (spec.shape) {
    case 'heart': {
      hook(group, 0.03);
      ribbonLoop(group, -0.03, '#A8262E');
      const geo = new THREE.ExtrudeGeometry(heartShape(0.12), extrudeOpts);
      geo.center();
      const m = new THREE.Mesh(geo, mat);
      m.position.y = top - 0.11;
      group.add(m);
      break;
    }
    case 'gingerbread': {
      hook(group, 0.03);
      ribbonLoop(group, -0.03, '#A8262E');
      const depth = 0.035;
      const geo = new THREE.ExtrudeGeometry(gingerbreadShape(), { ...extrudeOpts, depth });
      geo.translate(0, 0, -depth / 2); // keep the shape's own coordinates, so the face lands on the head
      const body = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), roughness: 0.75 }));
      body.position.y = top - 0.145;
      group.add(body);
      // Piped icing: flat, thin lines and small dots sitting on the cookie's front face.
      const z = depth / 2 + extrudeOpts.bevelThickness;
      const icing = new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.45 });
      const pipe = (pts, r = 0.0026) => {
        const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.2);
        body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 12, r, 8, false), icing));
      };
      const blob = (x, y, r, mat) => {
        const d = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
        d.scale.z = 0.45;
        d.position.set(x, y, z);
        body.add(d);
      };
      // Face: head centre is (0, 0.09), radius 0.054.
      blob(-0.017, 0.101, 0.0055, icing);
      blob(0.017, 0.101, 0.0055, icing);
      const smile = [];
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (1.18 + 0.64 * (i / 8));
        smile.push([Math.cos(a) * 0.02, 0.088 + Math.sin(a) * 0.016]);
      }
      pipe(smile);
      // Three candy buttons down the middle.
      const candy = [0xc42a33, 0x2f8a52, 0xc42a33].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 0.8 }));
      [0.02, -0.008, -0.036].forEach((y, i) => blob(0, y, 0.0065, candy[i]));
      // Squiggles across the wrists and ankles.
      const zig = (x0, y0, x1, y1, n, amp) => {
        const pts = [];
        const len = Math.hypot(x1 - x0, y1 - y0);
        const nx = -(y1 - y0) / len;
        const ny = (x1 - x0) / len;
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const o = i % 2 ? amp : -amp;
          pts.push([x0 + (x1 - x0) * t + nx * o, y0 + (y1 - y0) * t + ny * o]);
        }
        pipe(pts, 0.0022);
      };
      zig(-0.088, 0.03, -0.083, -0.016, 6, 0.005);
      zig(0.088, 0.03, 0.083, -0.016, 6, 0.005);
      zig(-0.062, -0.106, -0.017, -0.098, 6, 0.004);
      zig(0.017, -0.098, 0.062, -0.106, 6, 0.004);
      break;
    }
    case 'cane': {
      hook(group, 0.01);
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.28, 0),
        new THREE.Vector3(0.0, -0.1, 0),
        new THREE.Vector3(-0.004, -0.04, 0),
        new THREE.Vector3(-0.03, -0.012, 0),
        new THREE.Vector3(-0.062, -0.03, 0),
        new THREE.Vector3(-0.07, -0.065, 0)
      ]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(path, 128, 0.017, 20, false),
        new THREE.MeshPhysicalMaterial({ map: stripeTexture(color), roughness: 0.25, clearcoat: 1 })
      );
      tube.position.x = 0.035;
      group.add(tube);
      break;
    }
    case 'bell': {
      hook(group, 0.03);
      ribbonLoop(group, -0.03, '#A8262E');
      const profile = [
        [0.0, 0], [0.028, 0], [0.04, -0.02], [0.048, -0.07], [0.068, -0.12], [0.088, -0.135], [0.0, -0.135]
      ].map(([x, y]) => new THREE.Vector2(x, y));
      const bell = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), mat);
      bell.material.side = THREE.DoubleSide;
      bell.position.y = top - 0.02;
      group.add(bell);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.022, 24, 16), metalMaterial('gold'));
      clapper.position.y = top - 0.16;
      group.add(clapper);
      break;
    }
    default: {
      hook(group, 0.03);
      ribbonLoop(group, -0.03, '#A8262E');
      const geo = new THREE.ExtrudeGeometry(starShape(0.15, 0.062), extrudeOpts);
      geo.center();
      const m = new THREE.Mesh(geo, mat);
      m.position.y = top - 0.14;
      group.add(m);
    }
  }
}

/**
 * Builds an ornament from its spec. Textures:
 *  - bauble: paint (a canvas or url) wraps the front.
 *  - globe:  photo (a canvas or url) shows inside the glass.
 *  - name:   the face is lettered from the spec.
 */
export function buildOrnament(kind, spec = {}, { image = null, year = new Date().getFullYear() } = {}) {
  const group = new THREE.Group();
  const applyImage = (material) => {
    if (!image) return;
    const tint = material.isMeshBasicMaterial ? 0xe6e6e6 : 0xffffff;
    if (typeof image === 'string') {
      loadTexture(image).then((t) => {
        if (!t) return;
        material.map = t;
        material.color.set(tint);
        material.needsUpdate = true;
      });
    } else {
      const t = new THREE.CanvasTexture(image);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      material.map = t;
      material.color.set(tint);
      material.needsUpdate = true;
      group.userData.liveTexture = t;
    }
  };

  if (kind === 'bauble') {
    hook(group, 0.012, spec.cap);
    ribbonLoop(group, -0.012, spec.ribbon || '#C9A24E');
    cap(group, -0.045, spec.cap);
    const mat = finishMaterial(spec.color || '#A8262E', spec.finish);
    const ball = new THREE.Mesh(paintedSphereGeometry(), mat);
    ball.position.y = -0.055 - R_BALL;
    group.add(ball);
    applyImage(mat);
  } else if (kind === 'globe') {
    hook(group, 0.012, spec.cap);
    ribbonLoop(group, -0.012, '#A8262E');
    cap(group, -0.045, spec.cap);
    const cy = -0.055 - R_BALL;
    // The photo is unlit, so it shows its true colours in the dim room instead of turning muddy,
    // and it nearly fills the globe so it reads from a distance. Slightly below full brightness so
    // white areas do not glow.
    const photoMat = new THREE.MeshBasicMaterial({ color: 0x2a3e78, side: THREE.DoubleSide, toneMapped: false });
    const photo = new THREE.Mesh(new THREE.CircleGeometry(0.092, 64), photoMat);
    photo.position.set(0, cy + 0.01, 0.004);
    photo.userData.photo = true;
    group.add(photo);
    applyImage(photoMat);
    const snow = new THREE.Mesh(
      new THREE.SphereGeometry(0.098, 48, 16, 0, Math.PI * 2, Math.PI * 0.8, Math.PI * 0.2),
      new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.9 })
    );
    snow.position.y = cy;
    group.add(snow);
    const flakes = [];
    for (let i = 0; i < 18; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(0.03 + Math.random() * 0.07);
      flakes.push(v.add(new THREE.Vector3(0, cy, 0)));
    }
    const flakeMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.006, transparent: true, opacity: 0.75 });
    group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(flakes), flakeMat));
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(R_BALL, 64, 40),
      // Clear glass: a faint shell with crisp highlights, not a milky film over the photo.
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0,
        roughness: 0.02,
        transparent: true,
        opacity: 0.07,
        clearcoat: 0.6,
        envMapIntensity: 0.6,
        depthWrite: false
      })
    );
    glass.position.y = cy;
    group.add(glass);
    const baseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.092, 0.055, 48),
      new THREE.MeshPhysicalMaterial({ color: new THREE.Color(spec.base || '#24563C'), roughness: 0.3, clearcoat: 0.8 })
    );
    baseMesh.position.y = cy - R_BALL + 0.005;
    group.add(baseMesh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.006, 12, 64), metalMaterial(spec.cap));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = cy - R_BALL + 0.03;
    group.add(rim);
  } else if (kind === 'name') {
    const metal = spec.metal || 'gold';
    hook(group, 0.012, metal);
    ribbonLoop(group, -0.012, '#EDE6D6');
    const r = 0.14;
    const cy = -0.04 - r;
    const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.026, 72, 1, true), metalMaterial(metal));
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = cy;
    group.add(rimMesh);
    const faceMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.disc || '#1E2A5A'), roughness: 0.45 });
    const face = new THREE.Mesh(new THREE.CircleGeometry(r, 72), faceMat);
    face.position.set(0, cy, 0.013);
    group.add(face);
    const back = new THREE.Mesh(new THREE.CircleGeometry(r, 72), new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.disc || '#1E2A5A'), roughness: 0.45 }));
    back.rotation.y = Math.PI;
    back.position.set(0, cy, -0.013);
    group.add(back);
    nameFaceCanvas(spec.name, spec.disc || '#1E2A5A', metal, year).then((c) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      faceMat.map = t;
      faceMat.color.set(0xffffff);
      faceMat.needsUpdate = true;
    });
  } else {
    buildShape(group, spec);
  }
  return group;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry && o.geometry !== paintSphere) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.map && m.map.isCanvasTexture) m.map.dispose();
      m.dispose();
    }
  });
}
