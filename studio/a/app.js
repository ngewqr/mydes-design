// Concept A: the logo is written by hand on a blank page, then the page opens up.
import { LOGO } from '../shared/logo.js';
import { STUDIO, PROJECTS } from '../shared/content.js';
import { cover } from '../shared/art.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- The hand-drawn logo ----------
$('logoImg').setAttribute('href', LOGO.src);
const strokes = [];
LOGO.letters.forEach((letter, li) => {
  letter.forEach((d, si) => {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke-width', LOGO.pen);
    $('penStrokes').append(path);
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len} ${len + 1}`;
    strokes.push({ path, len, newLetter: si === 0 && li > 0 });
  });
});

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let drawToken = 0;

function draw() {
  const token = ++drawToken;
  document.body.classList.remove('drawn');
  const nib = $('nib');
  for (const s of strokes) s.path.style.strokeDashoffset = s.len;
  if (reduced) {
    for (const s of strokes) s.path.style.strokeDashoffset = 0;
    document.body.classList.add('drawn');
    return;
  }
  // A pen moves at about 760 units a second, slows into and out of each stroke,
  // and lifts for a moment between strokes and a little longer between letters.
  const SPEED = 760;
  let t0 = performance.now() + 350;
  const plan = strokes.map((s) => {
    t0 += s.newLetter ? 170 : 90;
    const dur = Math.max(260, (s.len / SPEED) * 1000);
    const item = { s, start: t0, dur };
    t0 += dur;
    return item;
  });
  const end = t0;
  const frame = (now) => {
    if (token !== drawToken) return;
    let tip = null;
    for (const { s, start, dur } of plan) {
      const k = Math.min(1, Math.max(0, (now - start) / dur));
      const e = easeInOut(k);
      s.path.style.strokeDashoffset = s.len * (1 - e);
      if (k > 0 && k < 1) tip = s.path.getPointAtLength(s.len * e);
    }
    if (tip) {
      nib.setAttribute('cx', tip.x);
      nib.setAttribute('cy', tip.y);
      nib.setAttribute('opacity', 1);
    } else nib.setAttribute('opacity', 0);
    if (now < end + 60) requestAnimationFrame(frame);
    else {
      nib.setAttribute('opacity', 0);
      document.body.classList.add('drawn');
    }
  };
  requestAnimationFrame(frame);
}
$('markBtn').addEventListener('click', draw);

// ---------- Content ----------
$('line').textContent = STUDIO.line;
$('about').textContent = STUDIO.about;
$('services').replaceChildren(...STUDIO.services.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
$('email').textContent = STUDIO.email;
$('email').href = `mailto:${STUDIO.email}`;

$('workList').replaceChildren(
  ...PROJECTS.map((p, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<a href="#work/${p.slug}" data-slug="${p.slug}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="t"></span><span class="k"><b></b>${p.year}</span></a>`;
    li.querySelector('.t').textContent = p.title;
    li.querySelector('.k b').textContent = p.kind;
    return li;
  })
);

// A preview of the project floats after the cursor, leaning into the movement.
const peek = $('peek');
let px = innerWidth / 2, py = innerHeight / 2, tx = px, ty = py, peekOn = false;
$('workList').addEventListener('pointerover', (e) => {
  const a = e.target.closest('a[data-slug]');
  if (!a) return;
  const p = PROJECTS.find((x) => x.slug === a.dataset.slug);
  peek.innerHTML = cover(p, 560, 420);
  peek.classList.add('on');
  peekOn = true;
});
$('workList').addEventListener('pointerleave', () => { peek.classList.remove('on'); peekOn = false; });
addEventListener('pointermove', (e) => { tx = e.clientX + 170; ty = e.clientY; });
(function follow() {
  const dx = tx - px;
  px += dx * 0.14;
  py += (ty - py) * 0.14;
  const lean = Math.max(-8, Math.min(8, dx * 0.04));
  peek.style.transform = `translate(${px - 140}px, ${py - 105}px) rotate(${lean}deg) scale(${peekOn ? 1 : 0.85})`;
  requestAnimationFrame(follow);
})();

// ---------- Views ----------
function show(view) {
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.dataset.view === view));
  document.body.classList.toggle('at-home', view === 'home');
  document.querySelectorAll('.top-nav a').forEach((a) => {
    const on = a.getAttribute('href') === `#${view}` || (view === 'project' && a.getAttribute('href') === '#work');
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function route() {
  const h = location.hash.replace(/^#/, '');
  peek.classList.remove('on');
  peekOn = false;
  if (h.startsWith('work/')) {
    const i = PROJECTS.findIndex((p) => p.slug === h.slice(5));
    if (i < 0) return show('work');
    const p = PROJECTS[i];
    const next = PROJECTS[(i + 1) % PROJECTS.length];
    $('pCover').innerHTML = cover(p, 1200, 900);
    $('pKind').textContent = `${p.kind} · ${p.year} · sample project`;
    $('pTitle').textContent = p.title;
    $('pBody').textContent = p.text;
    $('pNext').href = `#work/${next.slug}`;
    $('pNext').textContent = `Next: ${next.title}`;
    document.querySelector('.project').scrollTop = 0;
    // Restart the reveal for each project.
    const v = document.querySelector('.project');
    v.classList.remove('on');
    void v.offsetWidth;
    return show('project');
  }
  if (['work', 'studio', 'contact'].includes(h)) return show(h);
  show('home');
  draw();
}
addEventListener('hashchange', route);
route();
