// Paper-cuts (窗花, "window flowers") for the Chinese New Year window.
//
// A paper-cut is saved as data, not as an image:
//   { v: 1, n: 4 | 5 | 6 | 8, paper: 'round' | 'square', cuts: [[x, y, x, y, ...], ...] }
// Coordinates are in paper units: the paper's centre is 0,0 and a round sheet has radius 1
// (y points down, as on a canvas). Each cut is a closed shape. Folding the paper n ways and
// cutting once is the same as repeating every cut 2n times: turned by 360/n degrees and
// mirrored. That is how the finished pattern is drawn.

export const PATTERNS = [4, 5, 6, 8];
export const LIMITS = { cuts: 80, points: 6000 };
export const SQUARE = 0.8; // half the side of a square sheet
export const COLORS = {
  paper: '#D6281E',
  paperNight: '#5E0F0C'
};

const TAU = Math.PI * 2;
const r3 = (v) => Math.round(v * 1000) / 1000;

export const blankSpec = (n = 8, paper = 'round') => ({ v: 1, n, paper: n === 4 ? paper : 'round', cuts: [] });

// How far the paper reaches from the centre at a given angle.
export function reach(spec, angle) {
  if (spec.paper !== 'square') return 1;
  const a = Math.abs(((angle % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
  return SQUARE / Math.cos(a > Math.PI / 4 ? Math.PI / 2 - a : a);
}
export const extent = (spec) => (spec.paper === 'square' ? SQUARE * Math.SQRT2 : 1);

export function paperPath(ctx, spec) {
  ctx.beginPath();
  if (spec.paper === 'square') ctx.rect(-SQUARE, -SQUARE, SQUARE * 2, SQUARE * 2);
  else ctx.arc(0, 0, 1, 0, TAU);
}

function polyPath(ctx, p) {
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath();
}

// Paints the paper and its cuts. The context must be its own layer (cuts erase what is under
// them) and already scaled so one paper unit is the right size. `show` limits the drawing to
// the angles from -show to wedge+show, for the unfolding animation.
export function paintCut(ctx, spec, color = COLORS.paper, show = Math.PI) {
  ctx.save();
  if (show < Math.PI) {
    const w = Math.PI / spec.n;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 3, -show, w + show);
    ctx.closePath();
    ctx.clip();
  }
  ctx.fillStyle = color;
  paperPath(ctx, spec);
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (let k = 0; k < spec.n; k++) {
    for (const m of [1, -1]) {
      ctx.save();
      ctx.rotate((TAU * k) / spec.n);
      ctx.scale(1, m);
      for (const p of spec.cuts) {
        ctx.beginPath();
        polyPath(ctx, p);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

// A finished paper-cut as its own canvas, px wide, with the paper filling it.
export function renderCut(spec, px, color = COLORS.paper) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.max(8, Math.round(px));
  const ctx = c.getContext('2d');
  const s = c.width / 2 / extent(spec);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(s, s);
  paintCut(ctx, spec, color);
  return c;
}

// ---------- Shapes to punch ----------
const ring = (count, f) => Array.from({ length: count }, (_, i) => f((i / count) * TAU));
const flat = (pts) => pts.flat();

export const SHAPES = {
  circle: { label: 'Circle', pts: flat(ring(24, (t) => [Math.cos(t), Math.sin(t)])) },
  petal: { label: 'Petal', pts: flat(ring(28, (t) => [0.95 * Math.sin(t) * Math.sin(t / 2), -Math.cos(t)])) },
  diamond: { label: 'Diamond', pts: [0, -1, 0.55, 0, 0, 1, -0.55, 0] },
  // Plum blossom (梅花): five round petals with a small notch between each, one petal pointing out.
  blossom: { label: 'Blossom', pts: flat(ring(45, (t) => { const r = 0.58 + 0.42 * Math.sqrt(Math.abs(Math.cos(2.5 * t))); return [r * Math.sin(t), -r * Math.cos(t)]; })) },
  star: { label: 'Star', pts: flat(ring(10, (t) => { const r = Math.round((t / TAU) * 10) % 2 ? 0.42 : 1; return [r * Math.sin(t), -r * Math.cos(t)]; })) },
  moon: {
    label: 'Moon',
    pts: (() => {
      // Crescent: a circle with a smaller one taken out of its right side.
      const ax = 0.5333, ay = 0.846, out = [], inner = [];
      const a0 = Math.atan2(ay, ax), a1 = TAU - a0;
      for (let i = 0; i <= 14; i++) { const t = a0 + ((a1 - a0) * i) / 14; out.push([Math.cos(t), Math.sin(t)]); }
      const b0 = Math.atan2(-ay, ax - 0.45) + TAU, b1 = Math.atan2(ay, ax - 0.45);
      for (let i = 1; i < 12; i++) { const t = b0 + ((b1 - b0) * i) / 12; inner.push([0.45 + 0.85 * Math.cos(t), 0.85 * Math.sin(t)]); }
      return flat([...out, ...inner]);
    })()
  },
  goat: {
    label: 'Goat',
    pts: [-0.82, -0.3, -0.62, -0.18, 0.3, -0.22, 0.42, -0.5, 0.3, -0.72, 0.12, -0.88, 0.28, -0.95, 0.48, -0.82, 0.58, -0.62, 0.88, -0.45,
      0.86, -0.32, 0.66, -0.3, 0.62, -0.08, 0.55, -0.18, 0.46, 0.12, 0.46, 0.78, 0.34, 0.78, 0.32, 0.28, -0.36, 0.28, -0.38, 0.78,
      -0.5, 0.78, -0.56, 0.18, -0.7, 0.02, -0.68, -0.18]
  }
};
export const SIZES = { S: 0.07, M: 0.12, L: 0.19 };

// The shape at x,y with its top pointing away from the centre, as a cut.
export function stamp(name, x, y, size) {
  const pts = SHAPES[name].pts;
  const t = Math.atan2(y, x) + Math.PI / 2;
  const c = Math.cos(t), s = Math.sin(t);
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] * size, py = pts[i + 1] * size;
    out.push(r3(x + px * c - py * s), r3(y + px * s + py * c));
  }
  return out;
}

// ---------- Freehand cuts ----------
// Drops points that barely change the line (Ramer-Douglas-Peucker).
function simplify(pts, tol) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    let far = -1, best = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > best) { best = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Turns a drawn line into a closed cut, or null when it encloses too little to cut.
export function freehand(points) {
  if (points.length < 3) return null;
  const pts = simplify(points, 0.004).slice(0, 300);
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
  }
  if (pts.length < 3 || Math.abs(area / 2) < 0.0006) return null;
  return pts.flatMap(([x, y]) => [r3(x), r3(y)]);
}

export function countPoints(spec) {
  return spec.cuts.reduce((sum, p) => sum + p.length / 2, 0);
}

// Checks a paper-cut from the database or storage before drawing it.
export function valid(spec) {
  return !!spec && PATTERNS.includes(spec.n) && (spec.paper === 'round' || (spec.paper === 'square' && spec.n === 4)) &&
    Array.isArray(spec.cuts) && spec.cuts.length <= LIMITS.cuts &&
    spec.cuts.every((p) => Array.isArray(p) && p.length >= 6 && p.length % 2 === 0 && p.every((v) => typeof v === 'number' && Math.abs(v) < 3));
}
