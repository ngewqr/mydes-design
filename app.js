// Studio home: the page is a field of pixels. They gather into the logo, then into a picture
// for each service as you scroll, and scatter when the cursor comes close.
import { LOGO, tintedLogo } from './shared/logo.js';
import { STUDIO } from './shared/content.js';
import { cover } from './shared/art.js';
import { dotStamp } from './shared/dot.js';
import { listProjects, safeImage } from './shared/projects.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const INK = '#1A1916';
// MYDES orange, used sparingly: about one pixel in 25.
const ACCENT = '#E0743A';
const ACCENT_SHARE = 0.04;

const SERVICES = STUDIO.pitches;

// ---------- Page content ----------
$('tagline').textContent = STUDIO.tagline;
$('workTitle').textContent = STUDIO.workTitle;
$('contactLead').textContent = STUDIO.contactLead;
$('email').textContent = STUDIO.email;
$('email').href = `mailto:${STUDIO.email}`;
$('services').replaceChildren(...SERVICES.map(([shape, name, hook, text], i) => {
  const s = document.createElement('section');
  s.className = 'service';
  s.dataset.shape = shape;
  s.innerHTML = `<div class="copy"><span class="n">0${i + 1} · <span class="name"></span></span><h2></h2><p></p></div>`;
  s.querySelector('.name').textContent = name;
  s.querySelector('h2').textContent = hook;
  s.querySelector('p').textContent = text;
  return s;
}));
// The work grid: published projects from the admin. The section and its menu link stay hidden
// until at least one project is published.
listProjects().then(({ real, projects }) => {
  if (!real) return;
  $('work').hidden = false;
  $('workLink').hidden = false;
  $('grid').replaceChildren(...projects.map((p) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `/work/${encodeURIComponent(p.slug)}/`;
    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    const src = safeImage(p.cover_url);
    if (src) {
      const img = new Image();
      img.src = src;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      thumb.append(img);
    } else if (p.sample) thumb.innerHTML = cover(p.sample, 800, 600);
    const meta = document.createElement('div');
    meta.className = 'meta';
    const t = document.createElement('span');
    t.textContent = p.title;
    const k = document.createElement('span');
    k.textContent = p.kind || '';
    meta.append(t, k);
    a.append(thumb, meta);
    li.append(a);
    return li;
  }));
});

// ---------- Shapes, sampled into points ----------
const canvas = $('field');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, spacing = 6, phone = false;
let size = 4, stamps = {}; // dot size and its ink and orange stamps, set in build()
let logoCanvas = null;

function sample(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  drawFn(g, w, h);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const pts = [];
  for (let y = spacing / 2; y < c.height; y += spacing) {
    for (let x = spacing / 2; x < c.width; x += spacing) {
      if (data[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 128) pts.push([x, y]);
    }
  }
  return pts;
}

const cut = (g, fn) => { g.save(); g.globalCompositeOperation = 'destination-out'; fn(); g.restore(); };
// A filled shape with softly rounded corners: the outline is traced again with a round-jointed pen.
const soft = (g, s, pts, k = 0.05) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)));
  g.closePath();
  g.fill();
  g.save(); g.strokeStyle = g.fillStyle; g.lineJoin = 'round'; g.lineWidth = s * k; g.stroke(); g.restore();
};

const PICTURES = {
  packaging(g, s) {
    // An open-top box seen from above at an angle: three faces, separated by thin gaps.
    const cx = s / 2, top = s * 0.14, w = s * 0.4, d = s * 0.22, h = s * 0.4;
    const face = (pts) => soft(g, 1, pts, s * 0.06);
    face([[cx, top], [cx + w, top + d], [cx, top + 2 * d], [cx - w, top + d]]);
    face([[cx - w, top + d], [cx, top + 2 * d], [cx, top + 2 * d + h], [cx - w, top + d + h]]);
    face([[cx + w, top + d], [cx, top + 2 * d], [cx, top + 2 * d + h], [cx + w, top + d + h]]);
    cut(g, () => {
      g.lineWidth = s * 0.03;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - w, top + d); g.lineTo(cx, top + 2 * d); g.lineTo(cx + w, top + d);
      g.moveTo(cx, top + 2 * d); g.lineTo(cx, top + 2 * d + h);
      g.stroke();
      // The tape across the lid.
      g.lineWidth = s * 0.05;
      g.beginPath(); g.moveTo(cx - w / 2, top + d * 1.5); g.lineTo(cx + w / 2, top + d * 0.5); g.stroke();
    });
  },
  branding(g, s) {
    g.font = `700 ${s * 0.62}px Urbanist, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Aa', s / 2, s * 0.52);
  },
  design(g, s) {
    g.beginPath(); g.arc(s * 0.32, s * 0.34, s * 0.19, 0, Math.PI * 2); g.fill();
    soft(g, s, [[0.56, 0.2], [0.82, 0.2], [0.82, 0.46], [0.56, 0.46]], 0.08);
    soft(g, s, [[0.5, 0.59], [0.72, 0.88], [0.28, 0.88]], 0.08);
  },
  styling(g, s) {
    // A coat hanger.
    g.lineWidth = s * 0.055;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.arc(s * 0.5, s * 0.22, s * 0.08, Math.PI * 0.95, Math.PI * 2.25);
    g.lineTo(s * 0.5, s * 0.36);
    g.lineTo(s * 0.9, s * 0.7);
    g.lineTo(s * 0.1, s * 0.7);
    g.closePath();
    g.stroke();
  },
  interiors(g, s) {
    // A framed picture over a sofa, with a floor lamp beside it. Rounded, like real upholstery.
    const box = (x, y, w, h, k) => { g.beginPath(); if (g.roundRect) g.roundRect(s * x, s * y, s * w, s * h, s * k); else g.rect(s * x, s * y, s * w, s * h); };
    const r = (x, y, w, h, k = 0.04) => { box(x, y, w, h, k); g.fill(); };
    g.lineWidth = s * 0.045;
    box(0.3, 0.12, 0.32, 0.22, 0.03); g.stroke();
    r(0.14, 0.5, 0.62, 0.2, 0.06); // back
    r(0.07, 0.58, 0.14, 0.24, 0.06); // arms
    r(0.69, 0.58, 0.14, 0.24, 0.06);
    r(0.14, 0.7, 0.62, 0.12, 0.04); // seat
    r(0.12, 0.82, 0.04, 0.05, 0.015); // legs
    r(0.74, 0.82, 0.04, 0.05, 0.015);
    g.beginPath(); g.moveTo(s * 0.84, s * 0.31); g.lineTo(s * 0.97, s * 0.31); g.quadraticCurveTo(s * 0.95, s * 0.15, s * 0.905, s * 0.15); g.quadraticCurveTo(s * 0.86, s * 0.15, s * 0.84, s * 0.31); g.fill(); // shade
    r(0.89, 0.31, 0.03, 0.53, 0.015); // pole
    r(0.85, 0.84, 0.11, 0.03, 0.015); // base
  },
  characters(g, s) {
    // The round character with cat ears from the sample work.
    g.beginPath(); g.ellipse(s * 0.5, s * 0.56, s * 0.34, s * 0.3, 0, 0, Math.PI * 2); g.fill();
    soft(g, s, [[0.2, 0.44], [0.18, 0.15], [0.41, 0.31]], 0.07);
    soft(g, s, [[0.8, 0.44], [0.82, 0.15], [0.59, 0.31]], 0.07);
    cut(g, () => {
      g.beginPath(); g.arc(s * 0.38, s * 0.52, s * 0.045, 0, Math.PI * 2); g.arc(s * 0.62, s * 0.52, s * 0.045, 0, Math.PI * 2); g.fill();
      g.lineWidth = s * 0.035; g.lineCap = 'round';
      g.beginPath(); g.arc(s * 0.5, s * 0.6, s * 0.08, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
    });
  }
};

// Returns screen points for a section's shape.
function targetsFor(shape) {
  if (shape === 'logo') {
    const lw = Math.min(W * (phone ? 0.84 : 0.7), 760);
    const lh = lw * (LOGO.height / LOGO.width);
    const ox = (W - lw) / 2, oy = H * (phone ? 0.36 : 0.4) - lh / 2;
    return sample(lw, lh, (g) => g.drawImage(logoCanvas, 0, 0, lw, lh)).map(([x, y]) => [x + ox, y + oy]);
  }
  if (shape === 'dust') return null;
  const s = phone ? Math.min(W * 0.72, H * 0.4) : Math.min(W * 0.36, H * 0.6);
  const cx = phone ? W / 2 : W * 0.72, cy = phone ? H * 0.32 : H / 2;
  return sample(s, s, (g) => PICTURES[shape](g, s)).map(([x, y]) => [x + cx - s / 2, y + cy - s / 2]);
}

// ---------- The dots ----------
let dots = [];
let shapeNow = null;
const shapeCache = new Map();
let startTime = 0;

function build() {
  W = innerWidth;
  H = innerHeight;
  DPR = Math.min(devicePixelRatio, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  phone = W < 760;
  spacing = phone ? 4 : Math.max(5, Math.round(Math.min(W * 0.7, 760) / 130));
  size = Math.max(2, spacing * 0.72);
  stamps = { false: dotStamp(INK, size, DPR), true: dotStamp(ACCENT, size, DPR) };
  shapeCache.clear();
  const logo = targetsFor('logo');
  shapeCache.set('logo', logo);
  const old = dots;
  dots = logo.map(([tx, ty], i) => {
    const o = old[i];
    return o ? { ...o, tx, ty } : {
      x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, tx, ty,
      // The logo prints left to right, a few pixels at a time.
      wake: (tx / W) * 1.5 + Math.random() * 0.5, alpha: 0, a: 1, jx: Math.random() * 1000,
      hot: Math.random() < ACCENT_SHARE
    };
  });
  shapeNow = null;
  setShape(currentShape(), true);
}

function setShape(shape, force = false) {
  if (shape === shapeNow && !force) return;
  shapeNow = shape;
  if (!shapeCache.has(shape)) shapeCache.set(shape, targetsFor(shape));
  const pts = shapeCache.get(shape);
  if (!pts) {
    // Dust: spread out across the page, faint.
    for (const d of dots) { d.tx = Math.random() * W; d.ty = Math.random() * H; d.a = 0.22; d.dust = true; d.wait = Math.random() * 0.4; }
    return;
  }
  // Pair dots and targets in sweep order, so the pixels flow across the page instead of tangling.
  const key = ([x, y]) => x + y * 0.35;
  const order = dots.map((d, i) => [d.x + d.y * 0.35, i]).sort((a, b) => a[0] - b[0]);
  let list = pts.slice();
  if (list.length > dots.length) {
    // More points than dots: keep an even spread of them.
    const step = list.length / dots.length;
    list = Array.from({ length: dots.length }, (_, i) => list[Math.floor(i * step)]);
  }
  list.sort((a, b) => key(a) - key(b));
  order.forEach(([, i], k) => {
    const d = dots[i];
    const t = list[Math.floor((k * list.length) / dots.length)];
    d.tx = t[0]; d.ty = t[1]; d.a = 1; d.dust = false;
    d.wait = (k / dots.length) * 0.35 + Math.random() * 0.15;
  });
}

function currentShape() {
  const mid = innerHeight / 2;
  for (const s of document.querySelectorAll('[data-shape]')) {
    const r = s.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) return s.dataset.shape;
  }
  return 'logo';
}

const mouse = { x: -9999, y: -9999 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
addEventListener('touchend', () => { mouse.x = mouse.y = -9999; });

let last = performance.now();
function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = (now - startTime) / 1000;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const R = phone ? 70 : 110;
  for (const d of dots) {
    if (t < d.wake) continue;
    d.alpha = Math.min(d.a, d.alpha + dt * 2.4);
    if (d.alpha < d.a - 0.01 || d.alpha > d.a + 0.01) d.alpha += (d.a - d.alpha) * dt * 3;
    if (d.wait > 0) { d.wait -= dt; }
    else {
      let tx = d.tx, ty = d.ty;
      if (d.dust) { tx += Math.sin(t * 0.3 + d.jx) * 18; ty += Math.cos(t * 0.23 + d.jx) * 18; }
      d.vx += (tx - d.x) * 0.045;
      d.vy += (ty - d.y) * 0.045;
    }
    // The cursor pushes pixels aside; they spring back when it leaves.
    const dx = d.x - mouse.x, dy = d.y - mouse.y, dist2 = dx * dx + dy * dy;
    if (dist2 < R * R) {
      const dist = Math.sqrt(dist2) || 1, f = (1 - dist / R) ** 2 * 7;
      d.vx += (dx / dist) * f;
      d.vy += (dy / dist) * f;
    }
    d.vx *= 0.8;
    d.vy *= 0.8;
    d.x += d.vx;
    d.y += d.vy;
  }
  for (const d of dots) {
    if (t < d.wake) continue;
    ctx.globalAlpha = d.alpha;
    ctx.drawImage(stamps[d.hot], d.x - size / 2, d.y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
  if (!document.body.classList.contains('ready') && t > 2.2) document.body.classList.add('ready');
  requestAnimationFrame(tick);
}

function onScroll() {
  document.body.classList.toggle('scrolled', scrollY > innerHeight * 0.5);
  setShape(currentShape());
}

let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(build, 200); });
addEventListener('scroll', onScroll, { passive: true });

Promise.all([tintedLogo(INK, 3), document.fonts.load('700 40px Urbanist')]).then(([lc]) => {
  logoCanvas = lc;
  startTime = performance.now() + (reduced ? -5000 : 300);
  build();
  if (reduced) for (const d of dots) { d.x = d.tx; d.y = d.ty; d.alpha = 1; }
  onScroll();
  requestAnimationFrame(tick);
});

window.__field = { get count() { return dots.length; }, get shape() { return shapeNow; } };
