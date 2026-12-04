// Concept B: a flat sheet folds itself into a MYDES box. Open it and the work is printed inside.
import * as THREE from 'three';
import { LOGO } from '../shared/logo.js';
import { STUDIO, PROJECTS } from '../shared/content.js';
import { cover } from '../shared/art.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Renderer, scene, light ----------
const canvas = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const PAPER = new THREE.Color('#EFE9DF');
const scene = new THREE.Scene();
scene.background = PAPER;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfbf, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(3.2, 6.5, 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
sun.shadow.radius = 6;
sun.shadow.bias = -0.0004;
scene.add(sun);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.13 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.008;
floor.receiveShadow = true;
scene.add(floor);

// ---------- Textures ----------
const ORANGE = '#E0743A';
const CREAM = '#F2EBDF';
const INK = '#1A1916';
const PX = 640; // texture pixels per unit of board

function boardCanvas(w, h, fill) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * PX);
  c.height = Math.round(h * PX);
  const g = c.getContext('2d');
  g.fillStyle = fill;
  g.fillRect(0, 0, c.width, c.height);
  // A faint paper grain, so the board does not look like plastic.
  const img = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return { c, g };
}

function toTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

const logoImg = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = LOGO.src; });
const svgImg = (svg) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });

// Outside of the box: MYDES orange, with the cream logo on the front and lid.
function outside(w, h, kind) {
  const { c, g } = boardCanvas(w, h, ORANGE);
  const tex = toTexture(c);
  logoImg.then((img) => {
    if (kind === 'front' || kind === 'lid') {
      const lw = c.width * (kind === 'front' ? 0.62 : 0.34);
      const lh = lw * (LOGO.height / LOGO.width);
      g.drawImage(img, (c.width - lw) / 2, (c.height - lh) / 2, lw, lh);
    } else if (kind === 'side' || kind === 'back') {
      g.fillStyle = CREAM;
      g.font = `500 ${Math.round(c.height * 0.055)}px Urbanist, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const text = kind === 'back' ? STUDIO.services.join('  ·  ') : 'bymydes.com';
      g.save();
      g.translate(c.width / 2, c.height / 2);
      // Side panels stand up on their short edge, so their text runs across the board.
      if (kind === 'side') { g.rotate(-Math.PI / 2); g.font = `500 ${Math.round(c.width * 0.055)}px Urbanist, sans-serif`; }
      g.fillText(text, 0, 0);
      g.restore();
    }
    tex.needsUpdate = true;
  });
  return tex;
}

// Inside of the box: one project per panel.
function inside(w, h, project) {
  const { c, g } = boardCanvas(w, h, CREAM);
  const tex = toTexture(c);
  if (project) {
    const pad = c.height * 0.08;
    const labelH = c.height * 0.16;
    const aw = c.width - pad * 2;
    const ah = c.height - pad * 2 - labelH;
    svgImg(cover(project, Math.round(aw), Math.round(ah))).then((img) => {
      g.save();
      g.beginPath();
      g.roundRect(pad, pad, aw, ah, c.height * 0.03);
      g.clip();
      g.drawImage(img, pad, pad, aw, ah);
      g.restore();
      g.fillStyle = INK;
      g.textBaseline = 'middle';
      g.font = `500 ${Math.round(labelH * 0.42)}px Urbanist, sans-serif`;
      g.fillText(project.title, pad, c.height - pad - labelH * 0.45);
      g.fillStyle = '#8A847A';
      g.textAlign = 'right';
      g.font = `500 ${Math.round(labelH * 0.28)}px Urbanist, sans-serif`;
      g.fillText(project.kind, c.width - pad, c.height - pad - labelH * 0.45);
      tex.needsUpdate = true;
    });
  }
  return tex;
}

// ---------- The box: a die-cut sheet of hinged panels ----------
const W = 1.6, D = 1.0, H = 0.9, T = 0.012, FLAP = 0.3, TUCK = 0.24;
const EDGE = new THREE.MeshStandardMaterial({ color: '#D8C7A8', roughness: 0.95 });
const pickable = [];

// A flat panel lying on the sheet: inside face up (+y), outside face down.
function panel(w, d, inTex, outTex, project) {
  const mats = [EDGE, EDGE,
    new THREE.MeshStandardMaterial({ map: inTex, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ map: outTex, roughness: 0.62 }),
    EDGE, EDGE];
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, T, d), mats);
  m.castShadow = true;
  m.receiveShadow = true;
  if (project) { m.userData.project = project; pickable.push(m); }
  return m;
}

const box = new THREE.Group();
scene.add(box);
const [p0, p1, p2, p3, p4, p5] = PROJECTS;

const base = panel(W, D, inside(W, D, p0), outside(W, D, 'plain'), p0);
box.add(base);

function hinge(parent, pos) { const g = new THREE.Group(); g.position.copy(pos); parent.add(g); return g; }

const frontH = hinge(box, new THREE.Vector3(0, 0, D / 2));
const front = panel(W, H, inside(W, H, p1), outside(W, H, 'front'), p1);
front.position.z = H / 2; frontH.add(front);

const backH = hinge(box, new THREE.Vector3(0, 0, -D / 2));
const back = panel(W, H, inside(W, H, p2), outside(W, H, 'back'), p2);
back.position.z = -H / 2; backH.add(back);

const rightH = hinge(box, new THREE.Vector3(W / 2, 0, 0));
const right = panel(H, D, inside(H, D, p3), outside(H, D, 'side'), p3);
right.position.x = H / 2; rightH.add(right);

const leftH = hinge(box, new THREE.Vector3(-W / 2, 0, 0));
const left = panel(H, D, inside(H, D, p4), outside(H, D, 'side'), p4);
left.position.x = -H / 2; leftH.add(left);

const lidH = hinge(backH, new THREE.Vector3(0, 0, -H));
const lid = panel(W, D, inside(W, D, p5), outside(W, D, 'lid'), p5);
lid.position.z = -D / 2; lidH.add(lid);

const tuckH = hinge(lidH, new THREE.Vector3(0, 0, -D));
const tuck = panel(W * 0.96, TUCK, inside(W, TUCK, null), outside(W, TUCK, 'plain'));
tuck.position.z = -TUCK / 2; tuckH.add(tuck);

const flapRH = hinge(rightH, new THREE.Vector3(H - T, 0, 0));
const flapR = panel(FLAP, D * 0.9, inside(FLAP, D, null), outside(FLAP, D, 'plain'));
flapR.position.x = FLAP / 2; flapRH.add(flapR);

const flapLH = hinge(leftH, new THREE.Vector3(-(H - T), 0, 0));
const flapL = panel(FLAP, D * 0.9, inside(FLAP, D, null), outside(FLAP, D, 'plain'));
flapL.position.x = -FLAP / 2; flapLH.add(flapL);

// Fold amount f: 0 = flat sheet, 1 = closed box. Each part folds in its own window, like hands would.
const seg = (f, a, b) => THREE.MathUtils.smootherstep(f, a, b);
const R = Math.PI / 2;
function setFold(f) {
  const walls = seg(f, 0.0, 0.42) * R;
  frontH.rotation.x = -walls;
  backH.rotation.x = walls;
  rightH.rotation.z = walls;
  leftH.rotation.z = -walls;
  const flaps = seg(f, 0.36, 0.6) * R;
  flapRH.rotation.z = flaps;
  flapLH.rotation.z = -flaps;
  lidH.rotation.x = seg(f, 0.55, 0.88) * R;
  tuckH.rotation.x = seg(f, 0.8, 1.0) * R;
}

// ---------- Camera: a closed pose and an open (top-down) pose ----------
const tmp = new THREE.Vector3();
function pose(open) {
  const aspect = camera.aspect;
  const half = THREE.MathUtils.degToRad(camera.fov / 2);
  const fitHalf = Math.min(half, Math.atan(Math.tan(half) * aspect));
  // Open, the sheet is about 4 units wide: on a phone, fit its width.
  const radius = open ? (aspect < 0.8 ? 2.1 : 2.45) : 1.25;
  const dist = radius / Math.sin(fitHalf);
  const dir = open ? new THREE.Vector3(0, 0.94, 0.34) : new THREE.Vector3(0.62, 0.5, 0.78);
  const target = open ? new THREE.Vector3(0, 0, -0.62) : new THREE.Vector3(0, H * 0.42, 0);
  // On a phone the controls sit low, so lift the subject a little.
  if (aspect < 0.8) target.y -= open ? 0 : 0.12;
  if (aspect < 0.8 && open) target.z += 0.25;
  return { pos: target.clone().addScaledVector(dir.normalize(), dist), target };
}

// ---------- State and motion ----------
let fold = 0, foldFrom = 0, foldTo = 0, foldT = 1, foldDur = 1;
let yaw = 0, yawVel = 0, dragging = false, lastX = 0, moved = 0;
const autoSpin = 0.12;
let isOpen = true;

function animateFold(to, dur) {
  foldFrom = fold;
  foldTo = to;
  foldT = 0;
  foldDur = reduced ? 0.01 : dur;
  isOpen = to === 0;
  $('toggleBtn').textContent = isOpen ? 'Close the box' : 'Open the box';
  $('hint').textContent = isOpen ? 'Tap a panel to see the project' : 'Drag to turn it';
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
const camPos = new THREE.Vector3();
const camTarget = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (foldT < 1) {
    foldT = Math.min(1, foldT + dt / foldDur);
    fold = foldFrom + (foldTo - foldFrom) * THREE.MathUtils.smoothstep(foldT, 0, 1);
    if (foldT === 1 && !$('intro').classList.contains('on')) $('intro').classList.add('on');
  }
  setFold(fold);

  // Turning: drag with momentum while closed; settle square to the camera while open.
  if (!dragging) {
    if (fold > 0.95) { yawVel += (autoSpin - yawVel) * 0.02; yaw += yawVel * dt; }
    else {
      const goal = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;
      yaw += (goal - yaw) * Math.min(1, dt * 4);
      yawVel = 0;
    }
  }
  box.rotation.y = yaw;

  // The camera eases between the two poses as the box folds.
  const a = pose(true), b = pose(false);
  const k = THREE.MathUtils.smoothstep(fold, 0, 1);
  camPos.lerpVectors(a.pos, b.pos, k);
  camTarget.lerpVectors(a.target, b.target, k);
  camera.position.copy(camPos);
  camera.lookAt(camTarget);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
document.fonts.load('500 20px Urbanist').finally(() => setTimeout(() => animateFold(1, 3.2), 700));

// ---------- Input ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(e) {
  if (!isOpen || fold > 0.05) return null;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickable, false)[0];
  return hit ? hit.object.userData.project : null;
}

canvas.addEventListener('pointerdown', (e) => {
  dragging = true; moved = 0; lastX = e.clientX;
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', (e) => {
  if (dragging && fold > 0.95) {
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    moved += Math.abs(dx);
    yaw += dx * 0.008;
    yawVel = dx * 0.5;
  } else if (dragging) moved += Math.abs(e.clientX - lastX);
  canvas.classList.toggle('pick', !dragging && !!pick(e));
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  canvas.classList.remove('dragging');
  if (moved < 6) {
    const p = pick(e);
    if (p) openCard(p);
    else if (fold > 0.95) animateFold(0, 2.4); // tapping the closed box opens it
  }
});

$('toggleBtn').addEventListener('click', () => animateFold(isOpen ? 1 : 0, isOpen ? 2.6 : 2.4));

// ---------- Cards ----------
function openCard(p) {
  $('cCover').innerHTML = cover(p, 1000, 750);
  $('cKind').textContent = `${p.kind} · ${p.year} · sample project`;
  $('cTitle').textContent = p.title;
  $('cBody').textContent = p.text;
  $('cardWrap').hidden = false;
  $('cClose').focus();
}
const closeCard = () => { $('cardWrap').hidden = true; };
$('cClose').addEventListener('click', closeCard);
$('cardWrap').addEventListener('click', (e) => { if (e.target === $('cardWrap')) closeCard(); });

$('line').textContent = STUDIO.line;
$('email').textContent = STUDIO.email;
$('email').href = `mailto:${STUDIO.email}`;
$('services').replaceChildren(...STUDIO.services.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
$('contactLink').addEventListener('click', (e) => { e.preventDefault(); $('contactWrap').hidden = false; });
$('contactClose').addEventListener('click', () => { $('contactWrap').hidden = true; });
$('contactWrap').addEventListener('click', (e) => { if (e.target === $('contactWrap')) $('contactWrap').hidden = true; });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCard(); $('contactWrap').hidden = true; } });

// For the mock-up tests.
window.__box = { setFoldNow: (f) => { fold = foldTo = f; foldT = 1; isOpen = f === 0; }, get fold() { return fold; } };
