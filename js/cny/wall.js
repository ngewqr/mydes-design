// The shared window: lattice windows on a red wall, each pane holding one paper-cut, lit from
// behind. Drag to move, pinch or scroll to zoom, tap a paper-cut to read it. When a window
// fills, the next one appears beside it.
import { COLORS, renderCut, valid } from './cut.js';

export const COLS = 4, ROWS = 6, PER = COLS * ROWS;
const G = 0.1;   // lattice bar between panes
const F = 0.32;  // window frame
const GAP = 1.4; // wall between windows
export const WW = COLS + (COLS - 1) * G + F * 2;
export const WH = ROWS + (ROWS - 1) * G + F * 2;

const DAY = { wallTop: '#7A2318', wallBottom: '#4A120D', frame: '#2B140C', bar: '#3A1D12', paneIn: '#FFF6DE', paneOut: '#F2D29A', glow: 'rgba(255, 214, 150, 0)', paper: COLORS.paper, sill: '#24100A', plus: 'rgba(120, 40, 20, 0.35)' };
const NIGHT = { wallTop: '#2A0B08', wallBottom: '#140504', frame: '#1A0A06', bar: '#24100A', paneIn: '#FFD27A', paneOut: '#E8892E', glow: 'rgba(255, 170, 80, 0.22)', paper: COLORS.paperNight, sill: '#120603', plus: 'rgba(90, 20, 10, 0.45)' };

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const ease = (t) => 1 - Math.pow(1 - t, 3);

export function paneRect(pane) {
  const w = Math.floor(pane / PER), j = pane % PER;
  const c = j % COLS, r = Math.floor(j / COLS);
  return { x: w * (WW + GAP) + F + c * (1 + G), y: F + r * (1 + G), w: 1, h: 1, win: w };
}

export class Wall {
  constructor(canvas, { onPick = () => {}, onEmpty = () => {} } = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.onPick = onPick;
    this.onEmpty = onEmpty;
    this.rows = new Map(); // pane -> row
    this.cache = new Map(); // id:size:mode -> canvas
    this.born = new Map(); // id -> time it appeared, for the pop-in
    this.cam = { x: WW / 2, y: WH / 2, s: 60 };
    this.lights = false;
    this.focus = -1;
    this.insets = { top: 70, bottom: 110 };
    this.pointers = new Map();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.drag = null; });
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    this.resize();
  }

  // ---------- Data ----------
  setRows(rows) {
    this.rows.clear();
    for (const r of rows) if (valid(r.spec)) this.rows.set(r.pane, r);
    this.dirty();
  }

  add(row, pop = true) {
    if (!valid(row.spec)) return;
    this.rows.set(row.pane, row);
    if (pop) this.born.set(row.id, performance.now());
    this.dirty();
  }

  remove(id) {
    for (const [pane, r] of this.rows) if (r.id === id) this.rows.delete(pane);
    this.dirty();
  }

  get count() { return this.rows.size; }

  nextFree(from = 0) {
    for (let p = from; p < 5000; p++) if (!this.rows.has(p)) return p;
    return -1;
  }

  windows() {
    let top = -1;
    for (const p of this.rows.keys()) top = Math.max(top, p);
    const next = this.closed ? top : this.nextFree();
    return Math.max(1, Math.floor(Math.max(top, next) / PER) + 1);
  }

  setLights(on) { this.lights = on; this.dirty(); }

  // ---------- Camera ----------
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.W = this.c.clientWidth;
    this.H = this.c.clientHeight;
    this.c.width = Math.max(1, Math.round(this.W * dpr));
    this.c.height = Math.max(1, Math.round(this.H * dpr));
    if (!this.placed) { this.home(); this.placed = true; }
    this.clamp();
    this.dirty();
  }

  fitScale() {
    const h = this.H - this.insets.top - this.insets.bottom;
    return Math.max(8, Math.min((this.W - 24) / (WW + 0.6), h / (WH + 0.4)));
  }

  // Starts on the window that has the newest paper-cut.
  home() {
    let newest = null;
    for (const r of this.rows.values()) if (!newest || r.created_at > newest.created_at) newest = r;
    const win = newest ? paneRect(newest.pane).win : 0;
    this.cam = { x: win * (WW + GAP) + WW / 2, y: WH / 2 + (this.insets.bottom - this.insets.top) / 2 / this.fitScale(), s: this.fitScale() };
  }

  clamp() {
    const n = this.windows();
    const min = this.fitScale() * 0.55, max = Math.min(this.W, this.H) * 0.75;
    this.cam.s = Math.min(max, Math.max(min, this.cam.s));
    this.cam.x = Math.min((n - 1) * (WW + GAP) + WW, Math.max(0, this.cam.x));
    this.cam.y = Math.min(WH + 1, Math.max(-1, this.cam.y));
  }

  toWorld(sx, sy) { return [(sx - this.W / 2) / this.cam.s + this.cam.x, (sy - this.H / 2) / this.cam.s + this.cam.y]; }

  flyTo(pane, zoom = 2.6) {
    const r = paneRect(pane);
    const to = { x: r.x + 0.5, y: r.y + 0.5, s: Math.min(Math.min(this.W, this.H) * 0.5, this.fitScale() * zoom) };
    const from = { ...this.cam }, start = performance.now();
    const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1100;
    cancelAnimationFrame(this.flight);
    const step = (now) => {
      const k = ease(Math.min(1, (now - start) / ms));
      this.cam = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, s: from.s + (to.s - from.s) * k };
      this.draw();
      if (k < 1) this.flight = requestAnimationFrame(step);
    };
    this.flight = requestAnimationFrame(step);
  }

  // ---------- Input ----------
  down(e) {
    this.c.setPointerCapture(e.pointerId);
    cancelAnimationFrame(this.flight);
    this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
    else this.drag = { moved: 99 };
    this.pinch = null;
  }

  move(e) {
    if (!this.pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') this.c.style.cursor = this.hit(e) ? 'pointer' : 'grab';
      return;
    }
    const prev = this.pointers.get(e.pointerId);
    this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (this.pinch) this.zoomAt(mid[0], mid[1], d / this.pinch.d, mid[0] - this.pinch.mid[0], mid[1] - this.pinch.mid[1]);
      this.pinch = { d, mid };
      return;
    }
    if (!this.drag) return;
    this.drag.moved = Math.max(this.drag.moved, Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y));
    this.cam.x -= (e.clientX - prev[0]) / this.cam.s;
    this.cam.y -= (e.clientY - prev[1]) / this.cam.s;
    this.clamp();
    this.dirty();
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.drag && this.drag.moved < 8 && this.pointers.size === 0) {
      const h = this.hit(e);
      if (h && h.row) this.onPick(h.row);
      else if (h) this.onEmpty(h.pane);
    }
    if (this.pointers.size === 0) this.drag = null;
  }

  wheel(e) {
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), 0, 0);
    else { this.cam.x += e.deltaX / this.cam.s; this.clamp(); this.dirty(); }
  }

  // Zooms by k around a point on screen (client coordinates), moving by dx, dy as well.
  zoomAt(cx, cy, k, dx, dy) {
    const r = this.c.getBoundingClientRect();
    const px = cx - r.left, py = cy - r.top;
    const [wx, wy] = this.toWorld(px, py);
    this.cam.s *= k;
    this.clamp();
    const [nx, ny] = this.toWorld(px, py);
    this.cam.x += wx - nx - dx / this.cam.s;
    this.cam.y += wy - ny - dy / this.cam.s;
    this.clamp();
    this.dirty();
  }

  hit(e) {
    const r = this.c.getBoundingClientRect();
    const [x, y] = this.toWorld(e.clientX - r.left, e.clientY - r.top);
    const win = Math.floor(x / (WW + GAP));
    if (win < 0 || win >= this.windows()) return null;
    const lx = x - win * (WW + GAP) - F, ly = y - F;
    const c = Math.floor(lx / (1 + G)), rr = Math.floor(ly / (1 + G));
    if (c < 0 || c >= COLS || rr < 0 || rr >= ROWS) return null;
    if (lx - c * (1 + G) > 1 || ly - rr * (1 + G) > 1) return null;
    const pane = win * PER + rr * COLS + c;
    return { pane, row: this.rows.get(pane) };
  }

  // ---------- Drawing ----------
  dirty() {
    if (this.pending) return;
    this.pending = requestAnimationFrame(() => { this.pending = 0; this.draw(); });
  }

  image(row, px) {
    const size = Math.min(1024, Math.max(32, 2 ** Math.ceil(Math.log2(px))));
    const key = `${row.id}:${size}:${this.lights ? 'n' : 'd'}`;
    let img = this.cache.get(key);
    if (!img) {
      img = renderCut(row.spec, size, this.lights ? NIGHT.paper : DAY.paper);
      this.cache.set(key, img);
      if (this.cache.size > 900) this.cache.delete(this.cache.keys().next().value);
    }
    return img;
  }

  draw() {
    if (!this.W) return;
    const { ctx, dpr, cam } = this;
    const P = this.lights ? NIGHT : DAY;
    const now = performance.now();
    let animating = false;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, this.H);
    bg.addColorStop(0, P.wallTop);
    bg.addColorStop(1, P.wallBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.W, this.H);

    ctx.translate(this.W / 2, this.H / 2);
    ctx.scale(cam.s, cam.s);
    ctx.translate(-cam.x, -cam.y);

    const [vx0, vy0] = this.toWorld(0, 0), [vx1, vy1] = this.toWorld(this.W, this.H);
    const n = this.windows();
    const next = this.nextFree();
    for (let w = 0; w < n; w++) {
      const ox = w * (WW + GAP);
      if (ox > vx1 + 2 || ox + WW < vx0 - 2) continue;
      if (this.lights) {
        const g = ctx.createRadialGradient(ox + WW / 2, WH / 2, 1, ox + WW / 2, WH / 2, WH * 0.9);
        g.addColorStop(0, P.glow);
        g.addColorStop(1, 'rgba(255, 170, 80, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(ox - WW, -WH * 0.4, WW * 3, WH * 1.8);
      }
      // Frame and sill.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(ox + 0.12, 0.16, WW, WH);
      ctx.fillStyle = P.frame;
      ctx.fillRect(ox, 0, WW, WH);
      ctx.fillStyle = P.bar;
      ctx.fillRect(ox + F * 0.45, F * 0.45, WW - F * 0.9, WH - F * 0.9);
      ctx.fillStyle = P.sill;
      ctx.fillRect(ox - 0.25, WH, WW + 0.5, 0.22);

      for (let j = 0; j < PER; j++) {
        const pane = w * PER + j;
        const r = paneRect(pane);
        if (r.y > vy1 || r.y + 1 < vy0) continue;
        const g = ctx.createRadialGradient(r.x + 0.5, r.y + 0.45, 0.05, r.x + 0.5, r.y + 0.5, 0.75);
        g.addColorStop(0, P.paneIn);
        g.addColorStop(1, P.paneOut);
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, 1, 1);

        const row = this.rows.get(pane);
        if (row) {
          let k = 1;
          const b = this.born.get(row.id);
          if (b) {
            const t = (now - b) / 700;
            if (t >= 1) this.born.delete(row.id);
            else { k = ease(t) * (1 + 0.15 * Math.sin(t * Math.PI)); animating = true; }
          }
          const size = 0.84 * k;
          const img = this.image(row, size * cam.s * dpr);
          ctx.save();
          ctx.translate(r.x + 0.5, r.y + 0.5);
          ctx.rotate((hash(row.id) - 0.5) * 0.2);
          ctx.drawImage(img, -size / 2, -size / 2, size, size);
          ctx.restore();
        } else if (pane === next && !this.closed) {
          ctx.strokeStyle = P.plus;
          ctx.lineWidth = 0.035;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(r.x + 0.4, r.y + 0.5); ctx.lineTo(r.x + 0.6, r.y + 0.5);
          ctx.moveTo(r.x + 0.5, r.y + 0.4); ctx.lineTo(r.x + 0.5, r.y + 0.6);
          ctx.stroke();
          ctx.setLineDash([0.06, 0.05]);
          ctx.strokeRect(r.x + 0.08, r.y + 0.08, 0.84, 0.84);
          ctx.setLineDash([]);
        }
        if (pane === this.focus) {
          ctx.strokeStyle = '#E7B04A';
          ctx.lineWidth = 0.04;
          ctx.strokeRect(r.x + 0.03, r.y + 0.03, 0.94, 0.94);
        }
      }
    }
    if (animating) this.dirty();
  }
}
