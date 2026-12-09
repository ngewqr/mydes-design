// The reunion kitchen (bymydes.com/kitchen/): pick a dish from the menu, cook it step by step on
// the table, then eat it or wrap it up and send it to someone as a link. Nothing is stored: a gift
// travels inside its link.
import { Kitchen } from './scene.js';
import { dumplings } from './dumplings.js';
import { ramen } from './ramen.js';

// Each dish module registers here. See README "Little kitchen" for the dish contract.
const DISHES = [dumplings, ramen];
const SOON = [
];

const $ = (id) => document.getElementById(id);
const k = new Kitchen($('table'));
let dish = null, d = null, idx = -1, cur = null, mode = 'menu', busy = false, gift = null;

// ---------- Step card ----------
function card({ num = '', title, hint = '', bar = null }) {
  $('stepNum').textContent = num;
  $('stepNum').hidden = !num;
  $('stepTitle').textContent = title;
  $('stepHint').textContent = hint;
  $('stepBar').parentElement.hidden = bar == null;
  if (bar != null) $('stepBar').style.transform = `scaleX(${bar})`;
  $('step').hidden = false;
}

function dots() {
  $('dots').replaceChildren(...dish.steps.map((s, i) => {
    const el = document.createElement('i');
    if (i < idx) el.className = 'done';
    if (i === idx) el.className = 'now';
    return el;
  }));
}

const ui = {
  progress(v) { $('stepBar').parentElement.hidden = false; $('stepBar').style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; },
  hint(t) { $('stepHint').textContent = t; },
  next() {
    const at = idx;
    setTimeout(() => { if (idx === at) nextStep(); }, 450);
  }
};

// Shows the named panels and hides the rest.
function show(...ids) {
  for (const s of ['menu', 'ready', 'after', 'giftSheet', 'giftNote']) $(s).hidden = !ids.includes(s);
  $('foot').hidden = mode !== 'cook';
}

// ---------- Menu ----------
function buildMenu() {
  const list = $('dishes');
  list.replaceChildren(
    ...DISHES.map((x) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dish';
      b.innerHTML = '<span class="seal" aria-hidden="true"></span><span class="dn"><b></b><small></small></span>';
      const seal = b.querySelector('.seal');
      seal.textContent = x.name[0];
      seal.style.background = x.color;
      seal.dataset.dish = x.id;
      b.querySelector('b').textContent = x.name;
      b.querySelector('small').textContent = x.blurb;
      b.addEventListener('click', () => cook(x));
      return b;
    }),
    ...SOON.map((x) => {
      const li = document.createElement('div');
      li.className = 'dish soon';
      li.innerHTML = '<span class="seal" aria-hidden="true"></span><span class="dn"><b></b><small>Coming soon</small></span>';
      li.querySelector('.seal').textContent = x.name[0];
      li.querySelector('b').textContent = x.name;
      return li;
    })
  );
}

function menu() {
  mode = 'menu';
  gift = null;
  history.replaceState(null, '', location.pathname);
  k.reset();
  pictures();
  // The table behind the menu: the first dish, covered and ready.
  d = DISHES[0].setupServed(k);
  DISHES[0].wrap(d, true);
  $('step').hidden = true;
  show('menu');
}

// Each dish tile shows the finished dish, drawn once from the dish's own served table.
// The letter on its colour stays as the fallback if WebGL cannot draw it.
let pictured = false;
function pictures() {
  if (pictured) return;
  pictured = true;
  for (const x of DISHES) {
    try {
      k.reset();
      const sd = x.setupServed(k);
      const url = k.snapshot(x.photo ? x.photo(sd) : null);
      const seal = document.querySelector(`.seal[data-dish="${x.id}"]`);
      if (url && seal) {
        const img = new Image();
        img.alt = '';
        img.src = url;
        seal.replaceChildren(img);
        seal.classList.add('pic');
      }
    } catch (e) { console.warn('No picture for', x.id, e); }
  }
  k.snapshotDone();
  k.reset();
}

// ---------- Cooking ----------
function cook(x) {
  dish = x;
  mode = 'cook';
  k.reset();
  d = dish.setup(k);
  idx = -1;
  show();
  nextStep();
}

function nextStep() {
  if (cur && cur.end) cur.end(d);
  idx++;
  if (idx >= dish.steps.length) return ready();
  cur = dish.steps[idx];
  cur.ui = ui;
  card({ num: `Step ${idx + 1} of ${dish.steps.length}`, title: cur.title, hint: cur.hint, bar: null });
  dots();
  if (cur.start) cur.start(d, ui);
}

async function ready() {
  mode = 'ready';
  cur = null;
  card({ title: dish.ready, hint: 'Have some, or wrap it up for someone' });
  show('ready');
  await dish.serve(d);
}

$('skipBtn').addEventListener('click', () => { if (mode === 'cook' && cur && cur.skip) cur.skip(d, ui); });

// ---------- Eating ----------
function eat() {
  mode = 'eat';
  show();
  count();
}

function count() {
  const left = dish.eatables(d).length;
  if (left) card({ title: 'Have some', hint: `Tap a ${dish.piece} · ${left} left` });
  else {
    mode = 'after';
    card({ title: 'All gone', hint: gift ? `Say thank you to ${gift.f}` : 'Happy and full. Cook another round?' });
    $('againBtn').textContent = gift ? `Cook some for ${gift.f}` : 'Cook again';
    show('after');
  }
}

$('eatBtn').addEventListener('click', eat);
$('againBtn').addEventListener('click', () => cook(dish));
$('menuBtn').addEventListener('click', menu);

// ---------- Gifts ----------
const enc = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function dec(s) {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const x = DISHES.find((y) => y.id === o.d);
    if (!x) return null;
    return { dish: x, f: clip(o.f, 40) || 'A friend', t: clip(o.t, 40), m: clip(o.m, 160) };
  } catch (e) { return null; }
}

$('giftBtn').addEventListener('click', async () => {
  show();
  card({ title: 'Wrapping it up', hint: dish.wrapHint });
  await dish.wrap(d);
  card({ title: 'Send it to someone', hint: 'They open the link and get to eat it' });
  show('giftSheet');
  $('fromInput').focus({ preventScroll: true });
});

$('giftForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = $('fromInput').value.trim();
  if (!f) return $('fromInput').focus();
  const url = `${location.origin}/kitchen/?gift=${enc({ d: dish.id, f, t: $('toInput').value.trim(), m: $('noteInput').value.trim() })}`;
  const text = `${f} cooked you ${dish.noun || dish.name.toLowerCase()}`;
  $('linkOut').value = url;
  $('linkRow').hidden = false;
  if (navigator.share) {
    try { await navigator.share({ title: `${dish.name} · Little kitchen`, text, url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch (err) { $('linkOut').select(); }
});
$('copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('linkOut').value); toast('Link copied'); } catch (e) { $('linkOut').select(); }
});
$('giftBack').addEventListener('click', menu);

function openGift(g) {
  gift = g;
  dish = g.dish;
  mode = 'gift';
  k.reset();
  d = dish.setupServed(k);
  dish.wrap(d, true);
  card({ title: `${g.f} cooked you ${dish.noun || dish.name.toLowerCase()}`, hint: dish.openHint });
  $('noteFrom').textContent = g.t ? `To ${g.t}, from ${g.f}` : `From ${g.f}`;
  $('noteText').textContent = g.m;
  $('noteText').hidden = !g.m;
  show('giftNote');
}

// ---------- Pointer ----------
const canvas = $('table');
canvas.addEventListener('pointerdown', async (e) => {
  canvas.setPointerCapture(e.pointerId);
  if (mode === 'cook' && cur && cur.down) cur.down(d, e, ui);
  else if (mode === 'eat' && !busy) {
    const dm = k.pick(e, dish.eatables(d));
    if (!dm) return;
    busy = true;
    await dish.bite(d, dm);
    busy = false;
    count();
  } else if (mode === 'gift' && !busy) {
    busy = true;
    $('giftNote').hidden = true;
    card({ title: 'Still warm', hint: '' });
    await dish.unwrap(d);
    busy = false;
    eat();
  }
});
canvas.addEventListener('pointermove', (e) => { if (mode === 'cook' && cur && cur.move) cur.move(d, e, ui); });
const lift = (e) => { if (mode === 'cook' && cur && cur.up) cur.up(d, e, ui); };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
for (const type of ['touchstart', 'touchend', 'dblclick']) canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });

function toast(t) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- Start ----------
buildMenu();
const params = new URLSearchParams(location.search);
const g = params.get('gift') && dec(params.get('gift'));
const direct = DISHES.find((x) => x.id === params.get('dish'));
if (g) openGift(g);
else if (direct) cook(direct);
else menu();
