// The paper-cutting tool. The sheet starts flat; folding zooms into one wedge, which is the
// folded stack you cut. Cuts are drawn with a finger or mouse (scissors) or punched with shapes.
// Unfolding fans the wedge back out into the full pattern.
import { COLORS, LIMITS, blankSpec, countPoints, extent, freehand, paintCut, reach, stamp, SIZES } from './cut.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

export class Editor {
  constructor(canvas, { onChange = () => {}, onLimit = () => {} } = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.layer = document.createElement('canvas');
    this.onChange = onChange;
    this.onLimit = onLimit;
    this.spec = blankSpec();
    this.history = [];
    this.tool = 'scissors';
    this.size = 'M';
    this.folded = 0; // 0 flat, 1 folded and ready to cut
    this.stroke = null;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', () => { this.stroke = null; this.draw(); });
    // Quick taps (punching shapes) read as a double tap on phones, and iPhones zoom the page on a
    // double tap. Cancelling the touch's default stops that; the pointer events above still arrive.
    for (const type of ['touchstart', 'touchend', 'dblclick']) canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    this.resize();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.W = this.c.clientWidth;
    this.H = this.c.clientHeight;
    this.c.width = this.layer.width = Math.max(1, Math.round(this.W * dpr));
    this.c.height = this.layer.height = Math.max(1, Math.round(this.H * dpr));
    this.draw();
  }

  setSpec(spec) {
    this.spec = spec;
    this.history = [];
    this.draw();
    this.onChange(this.spec);
  }

  // ---------- Views ----------
  // The rotation that points the wedge's middle straight up.
  wedgeRot() { return -Math.PI / 2 - Math.PI / (2 * this.spec.n); }

  flatView() {
    const step = (Math.PI * 2) / this.spec.n;
    const rot = Math.round(this.wedgeRot() / step) * step; // same pattern, squared up
    const s = (Math.min(this.W, this.H) / 2 - 18) / extent(this.spec);
    return { x: this.W / 2, y: this.H / 2, s, rot };
  }

  foldedView() {
    const rot = this.wedgeRot();
    const w = Math.PI / this.spec.n;
    const pts = [[0, 0]];
    for (let i = 0; i <= 16; i++) {
      const a = (w * i) / 16, r = reach(this.spec, a);
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    const c = Math.cos(rot), s = Math.sin(rot);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) {
      const X = x * c - y * s, Y = x * s + y * c;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const pad = 28;
    const scale = Math.min((this.W - pad * 2) / (x1 - x0), (this.H - pad * 2) / (y1 - y0));
    return { x: this.W / 2 - ((x0 + x1) / 2) * scale, y: this.H / 2 - ((y0 + y1) / 2) * scale, s: scale, rot };
  }

  view() {
    const t = ease(this.folded), a = this.flatView(), b = this.foldedView();
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), s: lerp(a.s, b.s, t), rot: lerp(a.rot, b.rot, t) };
  }

  toPaper(e) {
    const r = this.c.getBoundingClientRect();
    const v = this.view();
    const dx = (e.clientX - r.left - v.x) / v.s, dy = (e.clientY - r.top - v.y) / v.s;
    const c = Math.cos(-v.rot), s = Math.sin(-v.rot);
    return [dx * c - dy * s, dx * s + dy * c];
  }

  // Animates between flat (0) and folded (1).
  animate(to, ms = 900) {
    const from = this.folded;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 1;
    return new Promise((done) => {
      const start = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - start) / ms);
        this.folded = from + (to - from) * k;
        this.draw();
        if (k < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
  }

  // ---------- Cutting ----------
  get ready() { return this.folded === 1; }

  down(e) {
    if (!this.ready) return;
    this.c.setPointerCapture(e.pointerId);
    this.start = [e.clientX, e.clientY];
    this.moved = 0;
    this.stroke = this.tool === 'scissors' ? [this.toPaper(e)] : null;
    this.draw();
  }

  move(e) {
    if (!this.start) return;
    this.moved = Math.max(this.moved, Math.hypot(e.clientX - this.start[0], e.clientY - this.start[1]));
    if (!this.stroke) return;
    const p = this.toPaper(e), last = this.stroke[this.stroke.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) * this.view().s > 2) {
      this.stroke.push(p);
      this.draw();
    }
  }

  up(e) {
    if (!this.start) return;
    let cut = null;
    if (this.tool === 'scissors' && this.stroke) cut = freehand(this.stroke);
    else if (this.tool !== 'scissors' && this.moved < 10) {
      const [x, y] = this.toPaper(e);
      cut = stamp(this.tool, x, y, SIZES[this.size]);
    }
    this.start = null;
    this.stroke = null;
    if (cut) this.add(cut);
    else this.draw();
  }

  add(cut) {
    if (this.spec.cuts.length >= LIMITS.cuts || countPoints(this.spec) + cut.length / 2 > LIMITS.points) {
      this.onLimit();
      this.draw();
      return;
    }
    this.history.push(this.spec.cuts);
    this.spec = { ...this.spec, cuts: [...this.spec.cuts, cut] };
    this.draw();
    this.onChange(this.spec);
  }

  undo() {
    if (!this.history.length) return;
    this.spec = { ...this.spec, cuts: this.history.pop() };
    this.draw();
    this.onChange(this.spec);
  }

  clear() {
    if (!this.spec.cuts.length) return;
    this.history.push(this.spec.cuts);
    this.spec = { ...this.spec, cuts: [] };
    this.draw();
    this.onChange(this.spec);
  }

  // ---------- Drawing ----------
  draw() {
    if (!this.W) return;
    const { ctx, layer, dpr, spec } = this;
    const v = this.view();
    const t = ease(this.folded);
    const show = Math.PI * (1 - t);

    const l = layer.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, layer.width, layer.height);
    l.setTransform(dpr, 0, 0, dpr, 0, 0);
    l.translate(v.x, v.y);
    l.rotate(v.rot);
    l.scale(v.s, v.s);
    paintCut(l, spec, COLORS.paper, show);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    ctx.save();
    ctx.shadowColor = 'rgba(60, 20, 10, 0.28)';
    ctx.shadowBlur = 18 * dpr;
    ctx.shadowOffsetY = 6 * dpr;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(v.x, v.y);
    ctx.rotate(v.rot);
    // Creases while flat; the two folded edges once folded.
    ctx.strokeStyle = 'rgba(255, 236, 214, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const n = spec.n;
    const lines = t < 0.5 ? Array.from({ length: n * 2 }, (_, k) => (Math.PI * k) / n) : [0, Math.PI / n];
    for (const a of lines) {
      const r = reach(spec, a);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * v.s, Math.sin(a) * r * v.s);
    }
    ctx.globalAlpha = (t < 0.5 ? 1 - t * 2 : (t - 0.5) * 2) * (t < 0.5 && spec.cuts.length ? 0.35 : 1);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    if (this.stroke && this.stroke.length > 1) {
      ctx.scale(v.s, v.s);
      ctx.beginPath();
      ctx.moveTo(this.stroke[0][0], this.stroke[0][1]);
      for (const [x, y] of this.stroke) ctx.lineTo(x, y);
      ctx.fillStyle = 'rgba(255, 245, 226, 0.45)';
      ctx.fill();
      ctx.lineWidth = 2 / v.s;
      ctx.strokeStyle = '#1A1916';
      ctx.stroke();
    }
  }
}
