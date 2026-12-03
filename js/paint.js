// Finger painting on a round pad. The pad's canvas doubles as the bauble texture:
// it is filled with the bauble colour and strokes are clipped to the circle.
export class PaintPad {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange || (() => {});
    this.base = '#A8262E';
    this.brush = { color: '#FFFFFF', size: 14 };
    this.strokes = [];
    this.current = null;
    this.bind();
    this.redraw();
  }

  setBase(color) {
    this.base = color;
    this.redraw();
  }

  setBrush(patch) {
    Object.assign(this.brush, patch);
  }

  get hasPaint() {
    return this.strokes.length > 0;
  }

  undo() {
    this.strokes.pop();
    this.redraw();
  }

  clear() {
    this.strokes = [];
    this.redraw();
  }

  point(e) {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * this.canvas.width, ((e.clientY - r.top) / r.height) * this.canvas.height];
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      this.current = { color: this.brush.color, size: this.brush.size, points: [this.point(e)] };
      this.strokes.push(this.current);
      this.redraw();
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.current) return;
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of events) this.current.points.push(this.point(ev));
      this.redraw();
    });
    const end = () => {
      this.current = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  redraw() {
    const { ctx: g, canvas: c } = this;
    g.save();
    g.fillStyle = this.base;
    g.fillRect(0, 0, c.width, c.height);
    g.beginPath();
    g.arc(c.width / 2, c.height / 2, c.width / 2 - 2, 0, Math.PI * 2);
    g.clip();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const s of this.strokes) {
      g.strokeStyle = s.color;
      g.fillStyle = s.color;
      g.lineWidth = s.size;
      if (s.points.length === 1) {
        g.beginPath();
        g.arc(s.points[0][0], s.points[0][1], s.size / 2, 0, Math.PI * 2);
        g.fill();
        continue;
      }
      g.beginPath();
      g.moveTo(s.points[0][0], s.points[0][1]);
      for (let i = 1; i < s.points.length - 1; i++) {
        const [x1, y1] = s.points[i];
        const [x2, y2] = s.points[i + 1];
        g.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
      const last = s.points[s.points.length - 1];
      g.lineTo(last[0], last[1]);
      g.stroke();
    }
    g.restore();
    this.onChange();
  }

  toBlob() {
    return new Promise((resolve) => this.canvas.toBlob(resolve, 'image/png'));
  }
}

// Crops an uploaded photo to a square, ready to sit inside the snow globe.
export async function photoCanvas(file, size = 512) {
  const bitmap = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const s = Math.min(bitmap.width, bitmap.height);
  g.drawImage(bitmap, (bitmap.width - s) / 2, (bitmap.height - s) / 2, s, s, 0, 0, size, size);
  bitmap.close && bitmap.close();
  return c;
}

export function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.85) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
