// Touch and motion input for the kitchen, beyond single taps and drags:
// two-finger pinch and twist, flicks, tilting the phone and shaking it.
//
// touch(canvas, h) calls, when present:
//   h.down(e) / h.move(e) / h.up(e)   one finger (or the mouse), as before
//   h.flick({ vx, vy, speed, e })     a fast swipe as the finger lifts (CSS px per second)
//   h.pinch(ratio, mid)               two fingers: distance now / distance at the start of this move (1 = no change)
//   h.twist(delta, mid)               two fingers: change in angle since the last move, radians, clockwise positive
//   h.twoDown(mid) / h.twoUp()        a second finger lands / the two-finger gesture ends
// On a desktop, ctrl + wheel (and trackpad pinch) pinches and shift + wheel twists.
//
// motion: tilt and shake from the phone's sensors. iOS asks for permission, which can only
// be requested inside a tap, so call motion.request() from a click handler.
//   motion.live            true once sensor readings have arrived
//   motion.onTilt = fn     fn({ x, y }) about 60 times a second; x is left/right, y is toward/away
//                          from you, each -1..1 (about 40 degrees), relative to how the phone was
//                          held when motion.level() was last called
//   motion.onShake = fn    fn(strength) for each shake; strength roughly 1 (gentle) to 3 (hard)
//   motion.level()         take the current angle as flat

const clamp = (v) => Math.max(-1, Math.min(1, v));

export function touch(canvas, h) {
  const pts = new Map();
  let two = null;

  const pair = () => {
    const [a, b] = [...pts.values()];
    return { dist: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mid: { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 } };
  };

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY, trail: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] });
    if (pts.size === 2) {
      // The first finger's drag gives way to the two-finger gesture.
      if (h.up) h.up(e);
      two = pair();
      if (h.twoDown) h.twoDown(two.mid);
    } else if (pts.size === 1 && h.down) h.down(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) { if (h.move && e.pointerType === 'mouse') h.move(e); return; }
    p.x = e.clientX; p.y = e.clientY;
    p.trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (p.trail.length > 8) p.trail.shift();
    if (two && pts.size >= 2) {
      const now = pair();
      if (h.pinch && two.dist > 0) h.pinch(now.dist / two.dist, now.mid);
      let da = now.ang - two.ang;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      if (h.twist) h.twist(da, now.mid);
      two = now;
    } else if (!two && h.move) h.move(e);
  });

  const lift = (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    pts.delete(e.pointerId);
    if (two) {
      if (pts.size < 2) { two = null; if (h.twoUp) h.twoUp(); }
      return;
    }
    if (h.up) h.up(e);
    // Speed over the last 100ms of the trail.
    const tr = p.trail, last = tr[tr.length - 1];
    let first = last;
    for (let i = tr.length - 1; i >= 0 && last.t - tr[i].t < 100; i--) first = tr[i];
    const dt = (last.t - first.t) / 1000;
    if (h.flick && dt > 0.01 && e.type === 'pointerup') {
      const vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt, speed = Math.hypot(vx, vy);
      if (speed > 500) h.flick({ vx, vy, speed, e });
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  // Desktop stand-ins: trackpad pinch arrives as ctrl + wheel.
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const mid = { clientX: e.clientX, clientY: e.clientY };
    if (e.ctrlKey && h.pinch) h.pinch(Math.exp(-e.deltaY * 0.01), mid);
    else if (e.shiftKey && h.twist) h.twist((e.deltaY || e.deltaX) * 0.004, mid);
  }, { passive: false });

  // Stop the browser zooming or scrolling the page under two fingers (Safari sends gesture events).
  for (const type of ['touchstart', 'touchmove', 'touchend', 'dblclick', 'gesturestart', 'gesturechange']) {
    canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
}

export const motion = {
  live: false,
  onTilt: null,
  onShake: null,
  base: null,
  raw: null,
  asked: false,

  // Listen straight away: where no permission is needed, readings just start arriving.
  listen() {
    if (this.listening) return;
    this.listening = true;
    addEventListener('deviceorientation', (e) => this.orient(e));
    addEventListener('devicemotion', (e) => this.shake(e));
  },

  async request() {
    this.listen();
    if (this.asked) return;
    this.asked = true;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
      }
      if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) {
        await DeviceMotionEvent.requestPermission().catch(() => {});
      }
    } catch (e) { /* refused or not in a tap: tilt and shake stay off, the fallbacks work */ }
  },

  level() { if (this.raw) this.base = { ...this.raw }; },

  orient(e) {
    if (e.beta == null || e.gamma == null) return;
    // Hold the phone upright or landscape: swap axes to match the screen.
    const turn = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let x = e.gamma, y = e.beta;
    if (turn === 90) { x = e.beta; y = -e.gamma; }
    else if (turn === -90 || turn === 270) { x = -e.beta; y = e.gamma; }
    this.raw = { x, y };
    if (!this.base) this.base = { x, y };
    this.live = true;
    if (this.onTilt) this.onTilt({ x: clamp((x - this.base.x) / 40), y: clamp((y - this.base.y) / 40) });
  },

  last: 0,
  shake(e) {
    const a = e.acceleration;
    if (!a || a.x == null) return;
    const g = Math.hypot(a.x, a.y, a.z);
    if (g > 14 && e.timeStamp - this.last > 180) {
      this.last = e.timeStamp;
      this.live = true;
      if (this.onShake) this.onShake(Math.min(3, g / 14));
    }
  }
};
