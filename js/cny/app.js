// Window flowers (窗花): the Chinese New Year 2027 page. Visitors fold red paper, cut a
// pattern, add a wish and paste it on a shared window that everyone sees live.
import { CONFIG } from '/js/config.js';
import { blankSpec, renderCut, SHAPES, valid } from './cut.js';
import { Editor } from './editor.js';
import { createStore, PaneTakenError } from './store.js';
import { Wall } from './wall.js';

const $ = (id) => document.getElementById(id);
const DRAFT = 'mydes-papercut-draft';
const SEEN = 'mydes-papercut-seen';
const store$ = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };

let store = null;
let mine = new Set();
let reading = null;
let target = -1; // the pane the new paper-cut goes into

// ---------- Toast ----------
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---------- The window ----------
const wall = new Wall($('wall'), {
  onPick: (row) => openCard(row),
  onEmpty: (pane) => { if (!CLOSED && pane === wall.nextFree()) openMaker(pane); }
});

function insets() {
  wall.insets = { top: $('wall').clientWidth < 600 ? 74 : 84, bottom: $('wall').clientWidth < 600 ? 96 : 90 };
}
insets();
addEventListener('resize', insets);

function updateCount() {
  const n = wall.count;
  $('count').textContent = n === 0 ? 'Be the first to add one' : `${n.toLocaleString()} paper-cut${n === 1 ? '' : 's'} so far`;
}

// Lights come on in the evening; the button switches them by hand.
function setLights(on) {
  wall.setLights(on);
  $('lightsBtn').setAttribute('aria-pressed', String(on));
  $('lightsBtn').setAttribute('aria-label', on ? 'Turn the lights off' : 'Turn the lights on');
  document.querySelector('meta[name="theme-color"]').content = on ? '#140504' : '#4A120D';
}
// Dates for the season, in the visitor's own time.
const now = new Date();
const CLOSED = now >= new Date('2027-02-21T00:00:00+11:00'); // after the Lantern Festival
const NYE = (now.getFullYear() === 2027 && now.getMonth() === 1 &&
  ((now.getDate() === 5 && now.getHours() >= 18) || (now.getDate() === 6 && now.getHours() < 2)));
const hour = now.getHours();
setLights(NYE || hour >= 19 || hour < 6);
$('lightsBtn').addEventListener('click', () => setLights(!wall.lights));

// ---------- Reading a paper-cut ----------
function openCard(row) {
  reading = row;
  const art = $('cardArt');
  const g = art.getContext('2d');
  g.clearRect(0, 0, art.width, art.height);
  const img = renderCut(row.spec, art.width * 0.86);
  g.drawImage(img, art.width * 0.07, art.width * 0.07);
  $('cardWish').textContent = row.wish || 'A paper-cut for the new year.';
  $('cardWish').hidden = false;
  $('cardName').textContent = row.from_name || 'Someone';
  $('cardWhen').textContent = `· ${new Date(row.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
  $('reportBtn').hidden = mine.has(row.id);
  $('scrim').hidden = $('card').hidden = false;
  wall.focus = row.pane;
  wall.dirty();
  history.replaceState(null, '', `?c=${row.id}${store && store.mode === 'local' ? '&demo' : ''}`);
}

function closeCard() {
  $('scrim').hidden = $('card').hidden = true;
  reading = null;
  wall.focus = -1;
  wall.dirty();
  history.replaceState(null, '', location.pathname + (store && store.mode === 'local' ? '?demo' : ''));
}
$('cardClose').addEventListener('click', closeCard);
$('scrim').addEventListener('click', closeCard);

$('shareBtn').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?c=${reading.id}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied');
  } catch (e) {
    prompt('Copy this link', url);
  }
});

$('reportBtn').addEventListener('click', async () => {
  if (!reading || !confirm('Report this paper-cut? It will be hidden for you, and we will review it.')) return;
  const id = reading.id;
  closeCard();
  wall.remove(id);
  updateCount();
  try { await store.report(id); } catch (e) { /* hidden here either way */ }
  toast('Thanks. We will take a look.');
});

// ---------- Making a paper-cut ----------
const tip = (t) => { $('tip').textContent = t || ''; };

const editor = new Editor($('cutCanvas'), {
  onChange: (spec) => {
    const has = spec.cuts.length > 0;
    $('unfoldBtn').disabled = !has;
    $('undoBtn').disabled = !editor.history.length;
    $('clearBtn').disabled = !has;
    drawThumb();
    if (has) tip('');
    store$(DRAFT, JSON.stringify(spec));
  },
  onLimit: () => tip('That is as much cutting as one sheet can take')
});

function drawThumb() {
  const t = $('thumb'), g = t.getContext('2d');
  g.clearRect(0, 0, t.width, t.height);
  g.drawImage(renderCut(editor.spec, t.width * 0.9), t.width * 0.05, t.width * 0.05);
}

// Tool buttons: scissors, then one per shape, each drawn from its outline.
const toolIcon = (pts) => {
  const d = [];
  for (let i = 0; i < pts.length; i += 2) d.push(`${i ? 'L' : 'M'}${(pts[i] * 10 + 12).toFixed(1)} ${(pts[i + 1] * 10 + 12).toFixed(1)}`);
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d.join('')}Z" fill="currentColor"/></svg>`;
};
$('tools').innerHTML =
  `<button type="button" data-tool="scissors" aria-pressed="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1L20 20M8.1 15.9L20 4"/></svg>Scissors</button>` +
  Object.entries(SHAPES).map(([k, s]) => `<button type="button" data-tool="${k}" aria-pressed="false">${toolIcon(s.pts)}${s.label}</button>`).join('');

function pressOne(group, btn) {
  group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
}

function toolTip() {
  tip(editor.tool === 'scissors' ? 'Draw a closed shape to cut it out' : `Tap the paper to punch a ${SHAPES[editor.tool].label.toLowerCase()}`);
}

$('tools').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pressOne($('tools'), b);
  editor.tool = b.dataset.tool;
  $('sizeSeg').hidden = editor.tool === 'scissors';
  toolTip();
});
$('sizeSeg').hidden = true;
$('sizeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  pressOne($('sizeSeg'), b);
  editor.size = b.dataset.v;
});

// Fold choices. Square paper only folds into 4.
function choose(n, paper) {
  const fresh = blankSpec(n, paper);
  pressOne($('foldSeg'), $('foldSeg').querySelector(`[data-v="${fresh.n}"]`));
  pressOne($('paperSeg'), $('paperSeg').querySelector(`[data-v="${fresh.paper}"]`));
  $('foldSeg').querySelectorAll('button').forEach((b) => { b.disabled = fresh.paper === 'square' && b.dataset.v !== '4'; });
  editor.setSpec(fresh);
}
$('foldSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && !b.disabled) choose(+b.dataset.v, editor.spec.paper);
});
$('paperSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) choose(b.dataset.v === 'square' ? 4 : editor.spec.n, b.dataset.v);
});

function step(name) {
  document.querySelectorAll('.mk-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  const order = ['fold', 'cut', 'open', 'sign'];
  document.querySelectorAll('.steps li').forEach((li) => {
    const i = order.indexOf(li.dataset.s), at = order.indexOf(name);
    li.className = i === at ? 'on' : i < at ? 'done' : '';
  });
  $('thumb').hidden = name !== 'cut';
}

function openMaker(pane = wall.nextFree()) {
  target = pane;
  closeCard();
  $('intro').hidden = true;
  $('maker').hidden = false;
  let draft = null;
  try { draft = JSON.parse(store$(DRAFT) || 'null'); } catch (e) { /* none */ }
  editor.folded = 0;
  editor.resize();
  if (valid(draft) && draft.cuts.length) {
    choose(draft.n, draft.paper);
    editor.setSpec(draft);
    tip('Your last paper-cut is still here');
  } else {
    const n = +($('foldSeg').querySelector('[aria-pressed="true"]') || { dataset: { v: 8 } }).dataset.v;
    choose(n, n === 4 ? editor.spec.paper : 'round');
    tip('Pick a paper and how many times to fold it');
  }
  step('fold');
}

function closeMaker() {
  $('maker').hidden = true;
  tip('');
}

$('makeBtn').addEventListener('click', () => openMaker());
$('mkClose').addEventListener('click', closeMaker);

$('foldBtn').addEventListener('click', async () => {
  step('cut');
  tip('');
  await editor.animate(1, 900);
  drawThumb();
  toolTip();
});

$('undoBtn').addEventListener('click', () => editor.undo());
$('clearBtn').addEventListener('click', () => editor.clear());

$('unfoldBtn').addEventListener('click', async () => {
  step('open');
  tip('');
  await editor.animate(0, 1500);
});

$('moreBtn').addEventListener('click', async () => {
  step('cut');
  await editor.animate(1, 900);
  toolTip();
});

$('nextBtn').addEventListener('click', () => {
  step('sign');
  $('nameInput').focus({ preventScroll: true });
});
$('backBtn').addEventListener('click', () => step('open'));

$('wishInput').addEventListener('input', () => { $('wishLeft').textContent = String(140 - $('wishInput').value.length); });

$('signForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const from_name = $('nameInput').value.trim().slice(0, 40);
  const wish = $('wishInput').value.trim().slice(0, 140) || null;
  const err = $('signError');
  err.hidden = true;
  if (!from_name) { err.textContent = 'Add your name so people know who made it.'; err.hidden = false; return; }
  const btn = $('pasteBtn');
  btn.disabled = true;
  try {
    let pane = target >= 0 && !wall.rows.has(target) ? target : wall.nextFree();
    let row = null;
    for (let tries = 0; !row && tries < 5; tries++) {
      try {
        row = await store.add({ pane, spec: editor.spec, from_name, wish });
      } catch (x) {
        if (!(x instanceof PaneTakenError)) throw x;
        pane = wall.nextFree(pane + 1); // someone took it a moment ago
      }
    }
    if (!row) throw new Error('The window is busy. Try again in a moment.');
    mine.add(row.id);
    store$(DRAFT, null);
    $('signForm').reset();
    $('wishLeft').textContent = '140';
    closeMaker();
    wall.add(row);
    updateCount();
    wall.focus = row.pane;
    wall.flyTo(row.pane, 1.7);
    setTimeout(() => { wall.focus = -1; wall.dirty(); }, 4000);
    toast('Pasted on the window. Happy New Year!');
  } catch (x) {
    err.textContent = x.message || 'Could not paste it. Try again.';
    err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('card').hidden) closeCard();
  else if (!$('maker').hidden) closeMaker();
  else if (!$('intro').hidden) $('intro').hidden = true;
});

// ---------- First visit ----------
$('introLook').addEventListener('click', () => { $('intro').hidden = true; store$(SEEN, '1'); });
$('introStart').addEventListener('click', () => { store$(SEEN, '1'); openMaker(); });

// ---------- Start ----------
(async () => {
  try {
    store = await createStore();
    const rows = await store.list();
    wall.setRows(rows);
    wall.home();
    wall.dirty();
    updateCount();
    store.subscribe((row) => {
      if (mine.has(row.id) || wall.rows.get(row.pane)?.id === row.id) return;
      wall.add(row);
      updateCount();
    });
    const id = new URLSearchParams(location.search).get('c');
    const shared = id && rows.find((r) => r.id === id);
    if (shared) {
      wall.focus = shared.pane;
      wall.flyTo(shared.pane, 1.7);
      openCard(shared);
    } else if (!store$(SEEN) && !CLOSED) {
      $('intro').hidden = false;
    }
  } catch (e) {
    $('count').textContent = 'The window could not load. Refresh to try again.';
    return;
  }
  if (CLOSED) {
    // The window stays online as an archive.
    wall.closed = true;
    wall.dirty();
    $('makeBtn').hidden = true;
    document.querySelector('.hint').textContent = 'The window closed after the Lantern Festival. Thank you for every wish.';
    document.querySelector('.hint').classList.add('closed');
  } else {
    $('makeBtn').disabled = false;
    if (NYE) toast('It is New Year’s Eve. The lights are on.');
  }
  if (CONFIG && store.mode === 'local') $('count').textContent += ' (demo)';
})();
