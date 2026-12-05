// Background music for the seasonal pages, behind a speaker button. Tracks, from Pixabay under the
// Pixabay Content License, re-encoded to 96 kbps and levelled to about -18 LUFS for background play:
//   /christmas2026/  "Christmas Music" by AtlasAudio (item 640694)
//   /cny2027/        "Chinese Music" by HitsLab (item 625342)
//
// Music starts when the page opens. Browsers block sound until the visitor interacts with the
// page, so when that happens it starts on the first tap, drag or key press instead. Turning it
// off with the button is remembered, and it then stays off on later visits.
const btn = document.getElementById('musicBtn');
// Each page names its own track on the button: data-src, and data-label for screen readers.
const SRC = btn.dataset.src || '/assets/christmas-music.mp3';
const LABEL = btn.dataset.label || 'Christmas music';
const KEY = 'mydes-music';
const VOLUME = 0.55;

let audio = null;
let playing = false;
let fade = 0;

const pref = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
const remember = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* private mode */ } };

function show(on) {
  playing = on;
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? 'Pause the music' : `Play ${LABEL}`);
  btn.title = on ? 'Pause the music' : 'Play music';
}

// Eases the volume to a target, then runs done().
function ramp(to, ms, done) {
  cancelAnimationFrame(fade);
  const from = audio.volume;
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms);
    audio.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k < 1) fade = requestAnimationFrame(step);
    else if (done) done();
  };
  fade = requestAnimationFrame(step);
}

let starting = null;
function play() {
  if (!starting) starting = start().finally(() => { starting = null; });
  return starting;
}

async function start() {
  if (playing) return true;
  if (!audio) {
    audio = new Audio(SRC);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
  }
  btn.classList.add('wait'); // the track may still be loading
  try {
    await audio.play();
  } catch (e) {
    show(false);
    return false;
  } finally {
    btn.classList.remove('wait');
  }
  show(true);
  ramp(VOLUME, 1500);
  return true;
}

function pause() {
  show(false);
  if (!audio) return;
  ramp(0, 500, () => { if (!playing) audio.pause(); });
}

btn.addEventListener('click', async () => {
  if (playing) {
    pause();
    remember('off');
  } else if (await play()) {
    disarm();
    remember('on');
  }
});

// Start on arrival unless the visitor turned it off before. If the browser blocks it, start on
// the first interaction instead (these are the events browsers accept as permission for sound).
const GESTURES = ['pointerup', 'touchend', 'mousedown', 'keydown'];
function onFirstGesture(e) {
  if (e.target.closest && e.target.closest('#musicBtn')) return; // the button handles itself
  disarm();
  if (!playing && pref() !== 'off') play().then((ok) => { if (!ok) arm(); });
}
function arm() { GESTURES.forEach((t) => addEventListener(t, onFirstGesture, true)); }
function disarm() { GESTURES.forEach((t) => removeEventListener(t, onFirstGesture, true)); }

// Quiet while the tab is in the background; carry on when the visitor comes back.
let resume = false;
document.addEventListener('visibilitychange', () => {
  if (!audio) return;
  if (document.hidden) { resume = playing; if (playing) { audio.pause(); } }
  else if (resume) { audio.play().catch(() => show(false)); }
});

show(false);
if (pref() !== 'off') play().then((ok) => { if (!ok) arm(); });
