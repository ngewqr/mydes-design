// The page controller: tree view, ornament picker, editors, placement and notes.
import { CONFIG } from './config.js';
import { TREE_CLOSES } from './seasons.js';
import { createStore, SlotTakenError } from './store.js';
import { TreeScene } from './scene.js';
import { VIEWS } from './room.js';
import { OrnamentPreview } from './preview.js';
import { PaintPad, photoCanvas, canvasToBlob } from './paint.js';
import { PALETTE, SHAPES, KIND_LABEL, defaultSpec, buildOrnament } from './ornaments.js';

const $ = (id) => document.getElementById(id);
const MINE_KEY = 'mydes-tree-mine';
const HOUSE_EVERY = 3; // every third spot carries a MYDES decoration
// After Christmas the tree stays online as a keepsake: everyone can still spin it and read the notes,
// but no new ornaments are hung (the database refuses them from the same date).
const CLOSED = new Date() >= TREE_CLOSES;

const state = { kind: null, spec: null, photo: null, view: 'tree', thumbs: {}, mine: null, busy: false };
let store;
let scene;
let preview;
let thumbs;
let pad;

// ---------- Helpers ----------
let toastTimer;
function toast(message, ms = 3200) {
  const t = $('toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const formatDate = (iso) => {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

function readMine() {
  try {
    return localStorage.getItem(MINE_KEY);
  } catch (e) {
    return null;
  }
}
function writeMine(id) {
  try {
    if (id) localStorage.setItem(MINE_KEY, id);
    else localStorage.removeItem(MINE_KEY);
  } catch (e) { /* private mode: the one-per-person limit is best effort */ }
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) {
    return false;
  }
}

// ---------- House decorations ----------
function houseRecords(slotCount) {
  const looks = [
    ['bauble', { color: '#A8262E', finish: 'shiny', ribbon: '#C9A24E', cap: 'gold' }],
    ['shape', { shape: 'star', color: '#D9B45E', finish: 'shiny' }],
    ['bauble', { color: '#D9B45E', finish: 'glitter', ribbon: '#A8262E', cap: 'gold' }],
    ['bauble', { color: '#EDE6D6', finish: 'matte', ribbon: '#A8262E', cap: 'gold' }],
    ['shape', { shape: 'heart', color: '#E3A3AC', finish: 'matte' }],
    ['bauble', { color: '#1E2A5A', finish: 'shiny', ribbon: '#C9A24E', cap: 'silver' }],
    ['shape', { shape: 'cane', color: '#B3202A', finish: 'shiny' }],
    ['bauble', { color: '#24563C', finish: 'shiny', ribbon: '#C9A24E', cap: 'gold' }],
    ['shape', { shape: 'gingerbread', color: '#A5652F', finish: 'matte' }],
    ['bauble', { color: '#B9BEC8', finish: 'glitter', ribbon: '#1E2A5A', cap: 'silver' }],
    ['shape', { shape: 'bell', color: '#D9B45E', finish: 'shiny' }],
    ['bauble', { color: '#E0702A', finish: 'glitter', ribbon: '#C9A24E', cap: 'gold' }],
    ['bauble', { color: '#E3A3AC', finish: 'shiny', ribbon: '#EDE6D6', cap: 'gold' }]
  ];
  const out = [];
  for (let slot = 0, i = 0; slot < slotCount; slot += HOUSE_EVERY, i++) {
    const [kind, spec] = looks[i % looks.length];
    out.push({ id: `house-${slot}`, house: true, slot, kind, spec });
  }
  return out;
}

// ---------- Views ----------
function setView(view) {
  if (state.view === 'note' && view !== 'note') {
    scene.endCloseup();
    $('lightbox').hidden = true;
  }
  state.view = view;
  const sheetOpen = view === 'picker' || view === 'editor';
  $('scrim').hidden = !(sheetOpen || view === 'note');
  // While reading a note the tree stays in view (the camera is close up on the ornament).
  $('scrim').classList.toggle('clear', view === 'note');
  $('sheet').hidden = !sheetOpen;
  $('pickerView').hidden = view !== 'picker';
  $('editorView').hidden = view !== 'editor';
  $('noteCard').hidden = view !== 'note';
  const placing = view === 'place';
  $('placeBar').hidden = !placing;
  $('placeHint').hidden = !placing;
  $('bar').hidden = placing || view === 'note';
  $('zoomBtn').hidden = placing;
  $('cityBtn').hidden = placing;
  $('musicBtn').hidden = placing;
  if (view === 'editor') preview.start();
  else preview.stop();
  if (sheetOpen) $('sheet').scrollTop = 0;
}

function closeOverlays() {
  if (state.view === 'place') {
    scene.hideSlots();
    scene.setZoom(0);
  }
  setView('tree');
}

function updateHangButton() {
  const btn = $('hangBtn');
  const mineObj = state.mine && scene.records.get(state.mine);
  if (CLOSED) btn.hidden = !mineObj; // only "Find my ornament" stays once the tree has closed
  btn.querySelector('span').textContent = mineObj ? 'Find my ornament' : 'Hang an ornament';
  btn.querySelector('svg').style.display = mineObj ? 'none' : '';
}

// ---------- Picker ----------
async function openPicker() {
  setView('picker');
  const cards = [...document.querySelectorAll('.kind')];
  for (const card of cards) {
    const kind = card.dataset.kind;
    const img = card.querySelector('img');
    if (state.thumbs[kind]) {
      img.src = state.thumbs[kind];
      continue;
    }
    const spec = defaultSpec(kind);
    if (kind === 'name') spec.name = 'Noel';
    state.thumbs[kind] = await thumbs.snapshot(kind, spec, null, 320, kind === 'name' ? 500 : 120);
    img.src = state.thumbs[kind];
  }
}

// ---------- Editor ----------
function radioGroup(label, items, current, onPick, { swatch = false, large = false, small = false } = {}) {
  const fs = document.createElement('fieldset');
  const lg = document.createElement('legend');
  lg.textContent = label;
  fs.appendChild(lg);
  const wrap = document.createElement('div');
  wrap.className = swatch ? 'swatches' : 'segment';
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', label);
  for (const [value, text] of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(value === current));
    if (swatch) {
      b.className = 'swatch' + (large ? ' lg' : '');
      b.style.background = value;
      b.setAttribute('aria-label', text);
      b.title = text;
    } else {
      b.className = 'seg' + (small ? ' sm' : '');
      b.textContent = text;
    }
    b.addEventListener('click', () => {
      for (const o of wrap.children) o.setAttribute('aria-checked', String(o === b));
      onPick(value);
    });
    wrap.appendChild(b);
  }
  fs.appendChild(wrap);
  return fs;
}

const swatchItems = (list) => list.map(([name, hex]) => [hex, name]);

function editorImage() {
  if (state.kind === 'bauble') return pad.canvas;
  if (state.kind === 'globe') return state.photo;
  return null;
}

function refreshPreview() {
  preview.show(state.kind, state.spec, editorImage());
}

let nameTimer;
function buildOptions() {
  const box = $('options');
  box.replaceChildren();
  const s = state.spec;
  const set = (key, rebuild = true) => (v) => {
    s[key] = v;
    if (key === 'color' && state.kind === 'bauble') pad.setBase(v);
    if (rebuild) refreshPreview();
  };
  if (state.kind === 'bauble') {
    box.append(
      radioGroup('Colour', swatchItems(PALETTE.bauble), s.color, set('color'), { swatch: true, large: true }),
      radioGroup('Finish', [['shiny', 'Shiny'], ['matte', 'Matte'], ['glitter', 'Glitter']], s.finish, set('finish')),
      radioGroup('Ribbon', swatchItems(PALETTE.ribbon), s.ribbon, set('ribbon'), { swatch: true }),
      radioGroup('Cap', [['gold', 'Gold cap'], ['silver', 'Silver cap']], s.cap, set('cap'))
    );
  } else if (state.kind === 'globe') {
    box.append(
      radioGroup('Base', swatchItems(PALETTE.base), s.base, set('base'), { swatch: true, large: true }),
      radioGroup('Cap', [['gold', 'Gold cap'], ['silver', 'Silver cap']], s.cap, set('cap'))
    );
  } else if (state.kind === 'name') {
    const field = document.createElement('div');
    field.className = 'field';
    field.innerHTML = '<label for="nameInput">Name to letter</label><input id="nameInput" type="text" placeholder="John Doe" autocomplete="name">';
    const input = field.querySelector('input');
    input.maxLength = CONFIG.maxName;
    input.value = s.name || '';
    input.addEventListener('input', () => {
      s.name = input.value.slice(0, CONFIG.maxName);
      clearTimeout(nameTimer);
      nameTimer = setTimeout(refreshPreview, 180);
    });
    box.append(
      field,
      radioGroup('Disc colour', swatchItems(PALETTE.disc), s.disc, set('disc'), { swatch: true, large: true }),
      radioGroup('Lettering', [['gold', 'Gold'], ['silver', 'Silver']], s.metal, set('metal'))
    );
  } else {
    box.append(
      radioGroup('Shape', SHAPES, s.shape, (v) => {
        s.shape = v;
        // A gingerbread man starts out cookie-brown and matte, unless a colour was already chosen.
        if (v === 'gingerbread' && !state.colorPicked) {
          s.color = '#A5652F';
          s.finish = 'matte';
          buildOptions();
        }
        refreshPreview();
      }),
      radioGroup('Colour', swatchItems(PALETTE.shape), s.color, (v) => {
        state.colorPicked = true;
        set('color')(v);
      }, { swatch: true, large: true }),
      radioGroup('Finish', [['shiny', 'Shiny'], ['matte', 'Matte'], ['glitter', 'Glitter']], s.finish, set('finish'))
    );
  }
}

function openEditor(kind, { keep = false } = {}) {
  if (!keep || state.kind !== kind) {
    state.kind = kind;
    state.colorPicked = false;
    state.spec = defaultSpec(kind);
    state.photo = null;
    $('fromInput').value = '';
    $('noteInput').value = '';
    $('noteCount').textContent = '0';
    $('photoLabel').textContent = 'Choose a photo';
    pad.clear();
    pad.setBase(state.spec.color || '#A8262E');
  }
  $('editorTitle').textContent = KIND_LABEL[kind];
  $('paintPanel').hidden = kind !== 'bauble';
  $('photoPanel').hidden = kind !== 'globe';
  $('editorError').hidden = true;
  buildOptions();
  setView('editor');
  refreshPreview();
}

function buildBrushControls() {
  const colours = $('brushColours');
  PALETTE.brush.forEach(([name, hex], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = hex;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', name);
    b.title = name;
    b.setAttribute('aria-checked', String(i === 0));
    b.addEventListener('click', () => {
      for (const o of colours.children) o.setAttribute('aria-checked', String(o === b));
      pad.setBrush({ color: hex });
    });
    colours.appendChild(b);
  });
  const sizes = $('brushSizes');
  [['Fine', 7], ['Medium', 14], ['Thick', 26]].forEach(([label, size]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg sm';
    b.textContent = label;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(size === 14));
    b.addEventListener('click', () => {
      for (const o of sizes.children) o.setAttribute('aria-checked', String(o === b));
      pad.setBrush({ size });
    });
    sizes.appendChild(b);
  });
}

// ---------- Placement ----------
function startPlacing() {
  if (!$('fromInput').value.trim()) {
    $('editorError').textContent = 'Add your name so people know who hung it.';
    $('editorError').hidden = false;
    $('fromInput').focus();
    return;
  }
  if (state.kind === 'globe' && !state.photo) {
    $('editorError').textContent = 'Choose a photo for your snow globe.';
    $('editorError').hidden = false;
    return;
  }
  const free = scene.freeSlots();
  if (!free.length) {
    $('editorError').textContent = 'The tree is full. Every spot has an ornament.';
    $('editorError').hidden = false;
    return;
  }
  try {
    $('placeThumb').src = preview.renderer.domElement.toDataURL('image/png');
  } catch (e) { /* the thumbnail is optional */ }
  $('placeKind').textContent = KIND_LABEL[state.kind];
  setView('place');
  const image = editorImage();
  const snapshotImage = image && image.tagName === 'CANVAS' ? cloneCanvas(image) : image;
  scene.showSlots(() => buildOrnament(state.kind, { ...state.spec }, { image: snapshotImage, year: CONFIG.year }));
  const slot = scene.frontmostFreeSlot();
  scene.selectSlot(slot);
  scene.faceSlot(slot, { zoom: 0.55 });
}

function cloneCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

async function confirmPlacement() {
  const slot = scene.selectedSlot;
  if (!slot || state.busy) return;
  state.busy = true;
  const btn = $('placeConfirm');
  btn.disabled = true;
  btn.textContent = 'Hanging';
  try {
    let image_url = null;
    if (state.kind === 'bauble' && pad.hasPaint) image_url = await store.uploadImage(await pad.toBlob(), 'png');
    if (state.kind === 'globe' && state.photo) image_url = await store.uploadImage(await canvasToBlob(state.photo), 'jpg');
    const from = $('fromInput').value.trim().slice(0, CONFIG.maxFrom);
    const note = $('noteInput').value.trim().slice(0, CONFIG.maxNote);
    const row = await store.add({
      slot: slot.index,
      kind: state.kind,
      spec: { ...state.spec },
      from_name: from || null,
      note: note || null,
      image_url
    });
    state.mine = row.id;
    writeMine(row.id);
    scene.hideSlots();
    scene.addOrnament(row, { animate: true });
    setView('tree');
    scene.faceSlot(slot, { zoom: 0.45 });
    updateHangButton();
    toast('Your ornament is on the tree.');
  } catch (err) {
    if (err instanceof SlotTakenError) {
      toast('Someone just took that spot. Pick another.');
      await syncOrnaments();
      const keep = scene.ghostBuild;
      scene.showSlots(keep);
      scene.selectSlot(scene.frontmostFreeSlot());
    } else {
      console.error(err);
      toast(err && err.message ? `Not hung: ${err.message}` : 'Not hung. Check your connection and try again.', 5000);
    }
  } finally {
    state.busy = false;
    btn.disabled = false;
    btn.textContent = 'Hang it here';
  }
}

// ---------- Notes ----------
// Visitors' pictures are drawn onto canvases rather than shown as images, so phones and browsers
// do not offer "Save image" on long-press or right-click. A screenshot still works; nothing stops that.
function loadPicture(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function clearCanvas(c) {
  c.getContext('2d').clearRect(0, 0, c.width, c.height);
}

function drawPicture(c, img) {
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, c.width, c.height);
}

// Tapping an ornament flies the camera to it, then opens its note.
function onOrnamentTap(record) {
  scene.focusOrnament(record);
  if (record.house) return;
  clearTimeout(onOrnamentTap.timer);
  onOrnamentTap.timer = setTimeout(() => openNote(record), 450);
}

async function openNote(record) {
  state.noteRecord = record;
  const mine = record.id === state.mine;
  $('noteMeta').textContent = `${KIND_LABEL[record.kind]} · hung ${formatDate(record.created_at)}${mine ? ' · yours' : ''}`;
  $('noteFrom').textContent = record.from_name ? `From ${record.from_name}` : 'From a visitor';
  $('noteText').textContent = record.note || '';
  $('noteText').hidden = !record.note;
  $('reportBtn').hidden = mine;
  $('noteThumb').removeAttribute('src');
  // Photos and paintings: show the picture itself, large, with tap to enlarge.
  const hasPicture = Boolean(record.image_url);
  $('notePhoto').hidden = !hasPicture;
  $('notePhoto').classList.toggle('round', record.kind === 'bauble');
  $('noteThumb').hidden = hasPicture;
  if (hasPicture) {
    const label = record.kind === 'globe' ? 'The photo in this snow globe' : 'The painting on this bauble';
    $('notePhotoCanvas').setAttribute('aria-label', label);
    $('lightboxCanvas').setAttribute('aria-label', label);
    clearCanvas($('notePhotoCanvas'));
    clearCanvas($('lightboxCanvas'));
    loadPicture(record.image_url).then((img) => {
      if (state.noteRecord !== record || !img) return;
      drawPicture($('notePhotoCanvas'), img);
      drawPicture($('lightboxCanvas'), img);
    });
  }
  setView('note');
  if (hasPicture) return;
  const src = await thumbs.snapshot(record.kind, record.spec || {}, record.image_url, 280, record.image_url || record.kind === 'name' ? 600 : 120);
  if (state.noteRecord === record) $('noteThumb').src = src;
}

async function reportNote() {
  const r = state.noteRecord;
  if (!r) return;
  if (!window.confirm('Report this ornament as inappropriate? Reported ornaments are hidden for review.')) return;
  try {
    await store.report(r.id);
    if (store.mode === 'local') scene.removeOrnament(r.id);
    toast('Reported. Thank you.');
  } catch (e) {
    toast('Could not send the report. Try again.');
  }
  setView('tree');
}

// ---------- Data ----------
async function syncOrnaments() {
  const rows = await store.list();
  const house = new Set(houseRecords(scene.slots.length).map((h) => h.slot));
  for (const r of rows) if (!house.has(r.slot)) scene.addOrnament(r);
}

// ---------- Start ----------
async function main() {
  if (!webglAvailable()) {
    $('loading').innerHTML = '<p>This tree needs a browser with WebGL.</p>';
    return;
  }
  const quality = matchMedia('(pointer: coarse)').matches || innerWidth < 700 ? 0.85 : 1;
  let city = VIEWS[0][0];
  try {
    const saved = localStorage.getItem('mydes-tree-view');
    if (VIEWS.some(([id]) => id === saved)) city = saved;
  } catch (e) { /* storage unavailable: keep the default */ }
  scene = new TreeScene($('stage'), {
    quality,
    city,
    year: CONFIG.year,
    onOrnamentTap,
    onSlotTap: () => {}
  });
  preview = new OrnamentPreview($('previewCanvas'), { year: CONFIG.year });
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbCanvas.height = 320;
  thumbs = new OrnamentPreview(thumbCanvas, { year: CONFIG.year });
  pad = new PaintPad($('paintPad'), { onChange: () => preview && preview.refreshTexture() });
  buildBrushControls();

  for (const h of houseRecords(scene.slots.length)) scene.addOrnament(h);

  // Wire up controls.
  $('hangBtn').addEventListener('click', () => {
    const mineObj = state.mine && scene.records.get(state.mine);
    if (mineObj) {
      scene.focusOrnament(mineObj.userData.record);
      return;
    }
    if (CLOSED) return;
    openPicker();
  });
  document.querySelectorAll('.kind').forEach((b) => b.addEventListener('click', () => openEditor(b.dataset.kind)));
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeOverlays));
  $('scrim').addEventListener('click', closeOverlays);
  $('backBtn').addEventListener('click', () => setView('picker'));
  $('undoBtn').addEventListener('click', () => pad.undo());
  $('clearBtn').addEventListener('click', () => pad.clear());
  $('photoInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      state.photo = await photoCanvas(file);
      $('photoLabel').textContent = 'Change photo';
      $('editorError').hidden = true;
      refreshPreview();
    } catch (err) {
      toast('That photo could not be opened. Try a JPEG or PNG.');
    }
  });
  $('noteInput').addEventListener('input', (e) => {
    $('noteCount').textContent = String(e.target.value.length);
  });
  $('chooseSpot').addEventListener('click', startPlacing);
  $('placeEdit').addEventListener('click', () => {
    scene.hideSlots();
    scene.setZoom(0);
    openEditor(state.kind, { keep: true });
  });
  $('placeConfirm').addEventListener('click', confirmPlacement);
  $('noteClose').addEventListener('click', () => setView('tree'));
  $('notePhoto').addEventListener('click', () => {
    $('lightbox').hidden = false;
    $('lightboxClose').focus();
  });
  $('lightbox').addEventListener('click', () => ($('lightbox').hidden = true));
  // No context menu or dragging on visitors' pictures.
  document.querySelectorAll('.no-save').forEach((el) => {
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('dragstart', (e) => e.preventDefault());
  });
  $('reportBtn').addEventListener('click', reportNote);
  const showCity = () => {
    const label = VIEWS.find(([id]) => id === city)[1];
    $('cityBtn').querySelector('span').textContent = label;
    $('cityBtn').setAttribute('aria-label', `Window view: ${label}. Tap to change the view.`);
  };
  showCity();
  $('cityBtn').addEventListener('click', () => {
    const i = VIEWS.findIndex(([id]) => id === city);
    city = VIEWS[(i + 1) % VIEWS.length][0];
    scene.setCity(city);
    showCity();
    try { localStorage.setItem('mydes-tree-view', city); } catch (e) { /* not saved; fine */ }
  });
  $('zoomBtn').addEventListener('click', () => scene.endCloseup({ restore: false }) || scene.setZoom(scene.zoomTarget > 0.5 ? 0 : 0.7));
  setInterval(() => {
    $('zoomBtn').querySelector('span').textContent = scene.zoomTarget > 0.5 ? 'See the whole tree' : 'Get closer';
  }, 250);
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('lightbox').hidden) $('lightbox').hidden = true;
    else if (state.view !== 'tree') closeOverlays();
    else scene.endCloseup();
  });

  // Load the shared tree.
  try {
    store = await createStore();
    await syncOrnaments();
    store.subscribe((row) => {
      scene.addOrnament(row, { animate: true });
      updateHangButton();
    });
  } catch (err) {
    console.error(err);
    toast('Some ornaments could not load. Check your connection.', 5000);
    store = store || { list: async () => [], add: async () => { throw new Error('offline'); }, report: async () => {}, uploadImage: async () => null, subscribe() {}, mode: 'offline' };
  }
  const mine = readMine();
  if (mine && scene.records.has(mine)) state.mine = mine;
  else if (mine) writeMine(null);
  if (CLOSED) {
    $('hint').textContent = 'Christmas 2026 is over. Thank you for decorating it with us. Tap any ornament to read its note.';
    $('closedLink').hidden = false;
  }
  updateHangButton();
  $('hangBtn').disabled = false;
  requestAnimationFrame(() => requestAnimationFrame(() => $('loading').classList.add('done')));
  window.__treeReady = true;
}

main();
