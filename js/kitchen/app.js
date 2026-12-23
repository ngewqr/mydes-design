// Little kitchen (bymydes.com/kitchen/): pick a dish from the menu, cook it step by step on
// the table, then eat it or wrap it up and send it to someone as a link. Nothing is stored: a gift
// travels inside its link.
import { Kitchen } from './scene.js';
import { touch, motion } from './gestures.js';
import { Garnish } from './garnish.js';
import { Heat, bin } from './heat.js';
import { TOPPINGS, MENU } from './extras.js';
import { dumplings } from './dumplings.js';
import { ramen } from './ramen.js';
import { pancakes } from './pancakes.js';
import { cake } from './cake.js';
import { burger } from './burger.js';
import { pizza } from './pizza.js';
import { friedrice } from './friedrice.js';
import { tacos } from './tacos.js';
import { udon } from './udon.js';
import { chickenrice } from './chickenrice.js';
import { sushi } from './sushi.js';

// Each dish module registers here. See README "Little kitchen" for the dish contract.
const DISHES = [dumplings, ramen, udon, chickenrice, sushi, friedrice, pizza, tacos, pancakes, burger, cake];
const SOON = [
];

const $ = (id) => document.getElementById(id);
const k = new Kitchen($('table'));
const gar = new Garnish(k);
let dish = null, d = null, idx = -1, cur = null, mode = 'menu', busy = false, gift = null, heat = null, grades = [], flaws = [];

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
  // True once the phone's tilt sensor is sending readings (never on a desktop).
  get tilting() { return motion.live; },
  // Real cooking time for a heat step: see heat.js.
  heat(opts) { return new Heat(k, opts, heatHooks); },
  // A free amount: the cook adds as much as they like; the meter shows the band that works.
  //   const a = ui.amount({ label: 'Filling', ideal: [0.45, 0.7] }); a.set(v); a.verdict() -> 'little' | 'right' | 'much'
  amount(opts) { return amount(opts); },
  // A mistake that carries on: shown on the result, e.g. ui.flaw('Too much soy: a bit salty').
  flaw(text) { if (!flaws.includes(text)) flaws.push(text); },
  get flaws() { return flaws.slice(); },
  // Food that cannot be saved: it goes in the bin and the dish starts again.
  //   ui.ruin({ title: 'The dumplings burst', hint: 'Too much filling…', objects: [...] })
  ruin(opts) { ruin(opts); },
  // A row of ingredient chips during a step, for free choices. items: [{ id, name, swatch, make? }].
  // pick(id) runs on every tap; the chip stays lit while chosen. Call ui.choicesDone() to hide it.
  choices(items, pick) { choices(items, pick); },
  choicesDone() { if (mode === 'cook') $('tops').hidden = true; },
  next() {
    const at = idx;
    setTimeout(() => { if (idx === at && mode === 'cook') nextStep(); }, 450);
  }
};

// Shows the named panels and hides the rest.
function show(...ids) {
  for (const s of ['menu', 'ready', 'tops', 'ruined', 'after', 'giftSheet', 'giftNote']) $(s).hidden = !ids.includes(s);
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
      b.addEventListener('click', () => { motion.request(); cook(x); });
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
  if (heat) heat.stop();
  gift = null;
  history.replaceState(null, '', location.pathname);
  k.reset();
  gar.clear();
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
  gar.clear();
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
  gar.clear();
}

// ---------- Cooking ----------
function cook(x) {
  dish = x;
  mode = 'cook';
  heat = null;
  grades = [];
  flaws = [];
  $('amt').hidden = true;
  k.reset();
  gar.clear();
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
  if (amt) amt.done();
  $('tops').hidden = true;
  // Only steps that can be done for you offer it (a heat step hides it while cooking).
  $('skipBtn').hidden = !cur.skip;
  // Hold the phone however it is held now as "flat" for tilting.
  motion.level();
  const hint = motion.live && cur.hintTilt ? cur.hintTilt : cur.hint;
  card({ num: `Step ${idx + 1} of ${dish.steps.length}`, title: cur.title, hint, bar: null });
  dots();
  if (cur.start) cur.start(d, ui);
}

async function ready() {
  mode = 'serving';
  cur = null;
  if (amt) amt.done();
  card({ title: dish.ready, hint: verdict() });
  show('ready');
  await dish.serve(d);
  if (mode !== 'serving') return;
  mode = 'ready';
  tray();
  show('ready', 'tops');
}

// ---------- Heat ----------
// The gauge in the step card, the button that takes the food off, and the bin for ruined food.
const heatHooks = {
  show(h) {
    heat = h;
    const e = $('heat');
    e.style.setProperty('--good', `${60 * h.goodEnd}%`);
    e.style.setProperty('--over', `${60 * (h.overEnd - h.goodEnd)}%`);
    e.hidden = false;
    $('offBtn').textContent = h.o.action;
    $('offBtn').hidden = false;
    $('skipBtn').hidden = true;
    this.gauge(h);
  },
  hide(h) {
    if (heat !== h) return;
    heat = null;
    $('heat').hidden = true;
    $('offBtn').hidden = true;
    $('skipBtn').hidden = !(cur && cur.skip);
  },
  gauge(h) {
    const at = h.level < 1 ? h.level * 40 : 40 + (h.level - 1) * 60;
    $('heatPin').style.left = `${Math.min(100, at)}%`;
  },
  say(t) { if (mode === 'cook') ui.hint(t); },
  off(h, how) {
    grades.push(how);
    toast(how === 'perfect' ? 'Just right' : `A little overdone`);
  },
  ruined(h) {
    ruin({ title: h.o.ruinTitle || `The ${h.o.food} ${h.o.plural ? 'are' : 'is'} ${h.o.ruin}`, objects: h.o.objects });
  }
};
let ruinedObjs = null;

function ruin({ title, hint = 'Throw it in the bin and start again', objects = [] }) {
  if (heat) heat.stop('ruined');
  mode = 'ruined';
  $('amt').hidden = true;
  card({ title, hint });
  show('ruined');
  ruinedObjs = objects;
}

// How it turned out, from the heat and the mistakes along the way.
function verdict() {
  if (flaws.length) return flaws.join(' · ');
  if (grades.includes('over')) return 'A little overdone, but still tasty';
  return grades.length ? 'Cooked just right' : 'Have some, or wrap it up for someone';
}

let amt = null;
function amount({ label = 'Amount', ideal = [0.4, 0.7] }) {
  const el = $('amt');
  $('amtBand').style.left = `${ideal[0] * 80}%`;
  $('amtBand').style.width = `${(ideal[1] - ideal[0]) * 80}%`;
  el.hidden = false;
  const a = amt = {
    value: 0,
    set(v) {
      a.value = Math.max(0, v);
      $('amtFill').style.width = `${Math.min(100, a.value * 80)}%`;
      const w = a.verdict();
      $('amtFill').classList.toggle('much', w === 'much');
      $('amtLabel').textContent = `${label}: ${w === 'little' ? 'a little' : w === 'right' ? 'just right' : 'a lot'}`;
    },
    verdict() { return a.value < ideal[0] ? 'little' : a.value <= ideal[1] ? 'right' : 'much'; },
    done() { if (amt === a) { el.hidden = true; amt = null; } }
  };
  a.set(0);
  return a;
}

$('offBtn').addEventListener('click', () => { if (heat) heat.takeOff(); });
$('binBtn').addEventListener('click', async () => {
  if (mode !== 'ruined' || busy) return;
  busy = true;
  show();
  const b = bin();
  b.position.set(2.7, 0, 1.9);
  b.scale.setScalar(0.001);
  k.stage.add(b);
  await k.tween(350, (e) => b.scale.setScalar(Math.max(0.001, e)));
  for (const o of ruinedObjs || []) {
    if (!o) continue;
    k.stage.attach(o);
    const s0 = o.scale.clone();
    k.tween(600, (e) => o.scale.copy(s0).multiplyScalar(Math.max(0.001, 1 - 0.7 * e)));
    await k.fly(o, b.position.clone().setY(1.0), 600, 1.2);
    o.visible = false;
  }
  await k.tween(250, (e) => { b.rotation.z = Math.sin(e * Math.PI * 3) * 0.08; });
  busy = false;
  ruinedObjs = null;
  cook(dish);
});

// ---------- Toppings ----------
// Once the dish is ready the cook can pick a topping from the tray and tap, drag or shake to add it.
let pick = null, lastAdd = null;
const icons = new Map();

function icon(id, make = (s) => TOPPINGS[id].make(s)) {
  if (icons.has(id)) return icons.get(id);
  let url = null;
  try {
    const o = make(7);
    o.position.set(0, 40, 0);
    k.stage.add(o);
    url = k.snapshot(o, 96);
    k.stage.remove(o);
  } catch (e) { url = null; }
  icons.set(id, url);
  return url;
}

function chip(id, name, swatch, make, onTap) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tchip';
  b.dataset.top = id;
  const sw = document.createElement('span');
  sw.className = 'sw';
  sw.style.background = swatch;
  const url = make ? icon(id, make) : null;
  if (url) { const img = new Image(); img.alt = ''; img.src = url; sw.append(img); }
  b.append(sw, document.createTextNode(name));
  b.addEventListener('click', () => { motion.request(); onTap(); });
  return b;
}

function choices(items, pick) {
  const chips = items.map((x) => chip(`c-${x.id}`, x.name, x.swatch || '#ddd', x.make, () => {
    for (const c of $('tray').querySelectorAll('.tchip')) c.classList.toggle('on', c.dataset.top === `c-${x.id}`);
    pick(x.id);
  }));
  k.snapshotDone();
  $('tray').replaceChildren(...chips);
  $('tray').scrollLeft = 0;
  $('tops').hidden = false;
}

function tray() {
  const ids = MENU[dish.id] || [];
  pick = null;
  const chips = ids.map((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tchip';
    b.dataset.top = id;
    const sw = document.createElement('span');
    sw.className = 'sw';
    sw.style.background = TOPPINGS[id].swatch;
    const url = icon(id);
    if (url) { const img = new Image(); img.alt = ''; img.src = url; sw.append(img); }
    b.append(sw, document.createTextNode(TOPPINGS[id].name));
    b.addEventListener('click', () => { motion.request(); choose(id); });
    return b;
  });
  k.snapshotDone();
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'tchip undo';
  undo.id = 'undoTop';
  undo.textContent = 'Undo';
  undo.hidden = true;
  undo.addEventListener('click', () => { gar.undo(); topHint(); });
  $('tray').replaceChildren(...chips, undo);
  $('tray').scrollLeft = 0;
  topHint();
}

function choose(id) {
  pick = id;
  for (const c of $('tray').querySelectorAll('.tchip[data-top]')) c.classList.toggle('on', c.dataset.top === id);
  // The first tap on a topping puts some on straight away, so it is clear what the tray does.
  addTop(gar.hitRandom(dish.photo ? dish.photo(d) : null));
}

function addTop(hit, batch) {
  if (!pick || !hit) return false;
  if (gar.full) { topHint('That is plenty. Have some, or gift it'); return false; }
  const ok = gar.add(pick, hit, batch ? { batch } : {});
  if (ok) topHint();
  return ok;
}

function topHint(t) {
  const n = gar.count;
  $('undoTop') && ($('undoTop').hidden = !n);
  if (mode !== 'ready') return;
  if (t) return card({ title: dish.ready, hint: t });
  // How it turned out stays on the card until a topping is picked.
  if (!pick) return card({ title: dish.ready, hint: flaws.length || grades.length ? `${verdict()}. Add toppings if you like` : 'Add some toppings, or have some now' });
  const name = TOPPINGS[pick].name.toLowerCase();
  card({ title: dish.ready, hint: `Tap or drag over the food to add ${name}${motion.live ? ', or shake' : ''}` });
}

$('skipBtn').addEventListener('click', () => { if (mode === 'cook' && !heat && cur && cur.skip) cur.skip(d, ui); });

// ---------- Eating ----------
function eat() {
  mode = 'eat';
  pick = null;
  show();
  count();
}

function count() {
  const list = dish.eatables(d);
  gar.rehome(list);
  const left = list.length;
  if (left) card({ title: 'Have some', hint: `Tap a ${dish.piece} · ${left} left` });
  else {
    mode = 'after';
    gar.sweep();
    card({ title: 'All gone', hint: gift ? `Say thank you to ${gift.f}` : 'Happy and full. Cook another round?' });
    $('againBtn').textContent = gift ? `Cook some for ${gift.f}` : 'Cook again';
    show('after');
  }
}

$('eatBtn').addEventListener('click', eat);
$('againBtn').addEventListener('click', () => { motion.request(); cook(dish); });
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
    return { dish: x, f: clip(o.f, 40) || 'A friend', t: clip(o.t, 40), m: clip(o.m, 160), x: Array.isArray(o.x) ? o.x : [] };
  } catch (e) { return null; }
}

$('giftBtn').addEventListener('click', async () => {
  if (mode !== 'ready' && mode !== 'serving') return;
  mode = 'wrap';
  pick = null;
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
  const url = `${location.origin}/kitchen/?gift=${enc({ d: dish.id, f, t: $('toInput').value.trim(), m: $('noteInput').value.trim(), ...(gar.count ? { x: gar.save() } : {}) })}`;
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
  gar.clear();
  d = dish.setupServed(k);
  gar.load(g.x);
  dish.wrap(d, true);
  card({ title: `${g.f} cooked you ${dish.noun || dish.name.toLowerCase()}`, hint: dish.openHint });
  $('noteFrom').textContent = g.t ? `To ${g.t}, from ${g.f}` : `From ${g.f}`;
  $('noteText').textContent = g.m;
  $('noteText').hidden = !g.m;
  show('giftNote');
}

// ---------- Touch, tilt and shake ----------
// Steps may handle, besides down/move/up: flick(d, v, ui), pinch(d, ratio, ui), twist(d, delta, ui),
// twoDown(d, ui), twoUp(d, ui), tilt(d, {x, y}, ui) and shake(d, strength, ui). See gestures.js.
const canvas = $('table');
const call = (name, ...args) => { if (mode === 'cook' && cur && cur[name]) cur[name](d, ...args, ui); };
touch(canvas, {
  async down(e) {
    // A direct ?dish= or gift link never passed through the menu tap, so ask for the sensors on the first touch.
    motion.request();
    if (mode === 'cook') return call('down', e);
    if (mode === 'ready' && pick) {
      lastAdd = { x: e.clientX, y: e.clientY, batch: ++gar.batch };
      addTop(gar.hitAt(e), lastAdd.batch);
      return;
    }
    if (mode === 'eat' && !busy) {
      const dm = k.pick(e, dish.eatables(d));
      if (!dm) return;
      busy = true;
      await dish.bite(d, dm);
      gar.eaten(dm);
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
  },
  move(e) {
    if (mode === 'ready' && pick && lastAdd) {
      // Dragging sprinkles a trail, a portion every so often.
      if (Math.hypot(e.clientX - lastAdd.x, e.clientY - lastAdd.y) < 34) return;
      lastAdd.x = e.clientX; lastAdd.y = e.clientY;
      addTop(gar.hitAt(e), lastAdd.batch);
      return;
    }
    call('move', e);
  },
  up(e) { lastAdd = null; call('up', e); },
  flick: (v) => call('flick', v),
  pinch: (r) => call('pinch', r),
  twist: (a) => call('twist', a),
  twoDown: () => call('twoDown'),
  twoUp: () => call('twoUp')
});
motion.onTilt = (t) => call('tilt', t);
motion.onShake = (s) => {
  if (mode === 'ready' && pick) {
    const b = ++gar.batch;
    for (let i = 0; i < 3; i++) addTop(gar.hitRandom(dish.photo ? dish.photo(d) : null), b);
    return;
  }
  call('shake', s);
};

function toast(t) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- Start ----------
// Android needs no permission for the sensors; iOS asks on the first dish tap (motion.request()).
motion.listen();
buildMenu();
const params = new URLSearchParams(location.search);
const g = params.get('gift') && dec(params.get('gift'));
const direct = DISHES.find((x) => x.id === params.get('dish'));
if (g) openGift(g);
else if (direct) cook(direct);
else menu();
