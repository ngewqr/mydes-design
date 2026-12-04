// Project editor for the studio website. The PIN is checked in the database (supabase/studio.sql)
// and kept only in memory on this page.
import { CONFIG } from '../../js/config.js';
import { STUDIO } from './content.js';

const $ = (id) => document.getElementById(id);
const HEADERS = { apikey: CONFIG.supabaseAnonKey, Authorization: `Bearer ${CONFIG.supabaseAnonKey}` };
let pin = '';
let projects = [];
let editing = null; // the project being edited (a copy)
let slugTouched = false;
let uploading = 0;

async function rpc(name, body) {
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, ...body })
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || 'The server did not answer. Try again.');
  if (data && data.error) throw new Error(data.error);
  return data;
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2400);
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// ---------- Images: shrink in the browser, then upload through the PIN-checked function ----------
async function shrink(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('That file could not be read as an image.');
  const size = { w: bmp.width, h: bmp.height };
  if (file.type === 'image/gif') return { blob: file, ...size };
  const MAX = 2400;
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((r) => c.toBlob(r, type, 0.86));
  // Keep the original when shrinking does not help.
  return { blob: blob && blob.size < file.size ? blob : file, ...size };
}

async function upload(file) {
  const fd = new FormData();
  fd.append('pin', pin);
  const { blob, w, h } = await shrink(file);
  fd.append('file', blob, file.name);
  const res = await fetch(`${CONFIG.supabaseUrl}/functions/v1/studio-upload`, { method: 'POST', headers: HEADERS, body: fd });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.url) throw new Error((data && data.error) || 'The upload failed. Try again.');
  return { url: data.url, w, h };
}

// Recommended sizes, shown next to each upload and checked after it.
const SIZES = {
  cover: { best: '2400 × 1800 px', min: [1600, 1200], note: 'Landscape, 4:3. The Work grid crops covers to 4:3, so keep the subject near the middle.' },
  image: { best: '2400 px wide', min: [1600, 0], note: 'Shown full width. Any shape works: landscape, square or portrait.' },
  pair: { best: '1600 × 2000 px each', min: [1000, 1250], note: 'Two portrait images side by side, both cropped to 4:5.' }
};
const GENERAL = 'JPG, PNG, WebP or GIF, up to 10 MB. Bigger photos are shrunk automatically, so upload the best quality you have.';

function sizeLine(kind) {
  const s = SIZES[kind];
  const p = el('p', 'size');
  p.append('Best size: ', el('b', null, s.best), `. ${s.note}`);
  return p;
}

function lowRes(kind, w, h) {
  const [mw, mh] = SIZES[kind].min;
  if (!w || (w >= mw && h >= mh)) return '';
  return `This image is ${w} × ${h} px, so it may look soft on large screens. ${SIZES[kind].best} is best.`;
}

function busy(delta) {
  uploading += delta;
  $('saveBtn').disabled = uploading > 0;
  $('saveBtn').textContent = uploading > 0 ? 'Uploading…' : 'Save';
}

// ---------- List ----------
async function load() {
  const data = await rpc('studio_list', {});
  projects = data.projects || [];
  renderList();
}

function renderList() {
  const live = projects.filter((p) => p.published).length;
  $('summary').textContent = `${projects.length} project${projects.length === 1 ? '' : 's'} · ${live} on the website`;
  $('empty').hidden = projects.length > 0;
  $('plist').replaceChildren(...projects.map((p, i) => {
    const li = el('li');
    if (p.cover_url) {
      const img = el('img');
      img.src = p.cover_url;
      img.alt = '';
      img.loading = 'lazy';
      li.append(img);
    } else li.append(el('div', 'noimg'));
    const info = el('div');
    const t = el('div', 't', p.title);
    t.append(el('span', `badge${p.published ? ' live' : ''}`, p.published ? 'On the website' : 'Draft'));
    info.append(t, el('div', 'm', [p.kind, p.year].filter(Boolean).join(' · ') || 'No category yet'));
    const acts = el('div', 'row-actions');
    const up = el('button', 'icon', '↑');
    up.type = 'button';
    up.disabled = i === 0;
    up.setAttribute('aria-label', `Move ${p.title} up`);
    up.addEventListener('click', () => move(i, -1));
    const down = el('button', 'icon', '↓');
    down.type = 'button';
    down.disabled = i === projects.length - 1;
    down.setAttribute('aria-label', `Move ${p.title} down`);
    down.addEventListener('click', () => move(i, 1));
    const edit = el('button', 'btn quiet sm', 'Edit');
    edit.type = 'button';
    edit.addEventListener('click', () => openEditor(p));
    acts.append(up, down, edit);
    li.append(info, acts);
    return li;
  }));
}

async function move(i, d) {
  const j = i + d;
  [projects[i], projects[j]] = [projects[j], projects[i]];
  renderList();
  try {
    await rpc('studio_reorder', { ids: projects.map((p) => p.id) });
  } catch (e) {
    showListError(e.message);
    await load();
  }
}

function showListError(msg) {
  $('listError').textContent = msg;
  $('listError').hidden = false;
  if (/PIN/.test(msg)) lock();
}

// ---------- Editor ----------
function openEditor(p) {
  editing = p
    ? { ...p, content: structuredClone(p.content || []) }
    : { id: null, title: '', slug: '', kind: '', year: new Date().getFullYear(), summary: '', content: [{ type: 'text', text: '' }], cover_url: null, published: false };
  slugTouched = !!p;
  $('edTitle').textContent = p ? `Edit: ${p.title}` : 'New project';
  $('fTitle').value = editing.title;
  $('fSlug').value = editing.slug;
  $('fKind').value = editing.kind || '';
  $('fYear').value = editing.year || '';
  $('fSummary').value = editing.summary || '';
  $('fPublished').checked = !!editing.published;
  $('deleteBtn').hidden = !p;
  $('edError').hidden = true;
  updateCount();
  $('coverWarn').hidden = true;
  renderCover();
  renderBlocks();
  updateViewLink();
  $('listView').hidden = true;
  $('editor').hidden = false;
  scrollTo(0, 0);
  $('fTitle').focus();
}

function closeEditor() {
  editing = null;
  $('editor').hidden = true;
  $('listView').hidden = false;
}

function updateViewLink() {
  const live = editing && editing.id && editing.published;
  $('viewLink').hidden = !live;
  if (live) $('viewLink').href = `c/project.html?p=${encodeURIComponent(editing.slug)}`;
}

function updateCount() {
  $('sumCount').textContent = `${$('fSummary').value.length} / 400`;
}

function renderCover() {
  const img = $('coverImg');
  img.hidden = !editing.cover_url;
  if (editing.cover_url) img.src = editing.cover_url;
  $('coverMsg').textContent = editing.cover_url ? 'Replace the cover image' : 'Choose a cover image';
}

// ---------- Story blocks ----------
const BLOCK_NAMES = { text: 'Paragraph', heading: 'Heading', image: 'Image', pair: 'Two images', quote: 'Quote' };

function newBlock(type) {
  if (type === 'image') return { type, url: '', caption: '' };
  if (type === 'pair') return { type, urls: ['', ''], caption: '' };
  if (type === 'quote') return { type, text: '', by: '' };
  return { type, text: '' };
}

function imageSlot(kind, url, onFile) {
  const slot = el('div', 'slot');
  if (url) {
    const img = el('img');
    img.src = url;
    img.alt = '';
    slot.append(img);
  }
  const drop = el('label', 'drop small');
  const input = el('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/gif';
  const msg = el('span', null, url ? 'Replace image' : 'Choose an image');
  drop.append(input, msg);
  wireDrop(drop);
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    busy(1);
    msg.textContent = 'Uploading…';
    try {
      const up = await upload(file);
      onFile(up);
      const w = lowRes(kind, up.w, up.h);
      renderBlocks();
      if (w) toast(w);
    } catch (err) {
      showEdError(err.message);
      msg.textContent = url ? 'Replace image' : 'Choose an image';
    } finally {
      busy(-1);
    }
  });
  slot.append(drop);
  return slot;
}

function renderBlocks() {
  const list = editing.content;
  $('blocks').replaceChildren(...list.map((b, i) => {
    const li = el('li', 'block');
    const head = el('div', 'block-head');
    head.append(el('span', 'kind', BLOCK_NAMES[b.type] || b.type));
    const mk = (label, aria, fn, disabled) => {
      const btn = el('button', 'icon', label);
      btn.type = 'button';
      btn.disabled = disabled;
      btn.setAttribute('aria-label', aria);
      btn.addEventListener('click', fn);
      return btn;
    };
    const swap = (j) => { [list[i], list[j]] = [list[j], list[i]]; renderBlocks(); };
    head.append(
      mk('↑', 'Move up', () => swap(i - 1), i === 0),
      mk('↓', 'Move down', () => swap(i + 1), i === list.length - 1),
      mk('✕', 'Remove', () => {
        const empty = !(b.text || b.url || (b.urls || []).some(Boolean));
        if (empty || confirm(`Remove this ${BLOCK_NAMES[b.type].toLowerCase()}?`)) { list.splice(i, 1); renderBlocks(); }
      }, false)
    );
    li.append(head);

    const field = (tag, cls, value, placeholder, onInput, max) => {
      const f = el(tag, cls);
      f.value = value || '';
      f.placeholder = placeholder;
      if (max) f.maxLength = max;
      if (tag === 'textarea') f.rows = 4;
      f.addEventListener('input', () => onInput(f.value));
      return f;
    };
    if (b.type === 'text') li.append(field('textarea', null, b.text, 'Write a paragraph…', (v) => { b.text = v; }, 6000));
    if (b.type === 'heading') li.append(field('input', 'h-input', b.text, 'A short heading', (v) => { b.text = v; }, 120));
    if (b.type === 'quote') {
      li.append(field('textarea', null, b.text, 'What the client said…', (v) => { b.text = v; }, 800));
      li.append(field('input', null, b.by, 'Who said it (optional)', (v) => { b.by = v; }, 120));
    }
    if (b.type === 'image') {
      li.append(sizeLine('image'));
      const imgs = el('div', 'imgs');
      imgs.append(imageSlot('image', b.url, (up) => { b.url = up.url; b.w = up.w; b.h = up.h; }));
      li.append(imgs, field('input', null, b.caption, 'Caption (optional)', (v) => { b.caption = v; }, 200));
    }
    if (b.type === 'pair') {
      li.append(sizeLine('pair'));
      const imgs = el('div', 'imgs two');
      [0, 1].forEach((k) => imgs.append(imageSlot('pair', b.urls[k], (up) => { b.urls[k] = up.url; })));
      li.append(imgs, field('input', null, b.caption, 'Caption (optional)', (v) => { b.caption = v; }, 200));
    }
    return li;
  }));
}

document.querySelectorAll('[data-add]').forEach((btn) => btn.addEventListener('click', () => {
  editing.content.push(newBlock(btn.dataset.add));
  renderBlocks();
  const last = $('blocks').lastElementChild;
  last.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const f = last.querySelector('textarea, input:not([type=file])');
  if (f) f.focus({ preventScroll: true });
}));

$('fTitle').addEventListener('input', () => { if (!slugTouched) $('fSlug').value = slugify($('fTitle').value); });
$('fSlug').addEventListener('input', () => { slugTouched = true; });
$('fSlug').addEventListener('change', () => { $('fSlug').value = slugify($('fSlug').value); });
$('fSummary').addEventListener('input', updateCount);

$('coverFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  busy(1);
  $('coverMsg').textContent = 'Uploading…';
  try {
    const up = await upload(file);
    editing.cover_url = up.url;
    const w = lowRes('cover', up.w, up.h);
    $('coverWarn').textContent = w;
    $('coverWarn').hidden = !w;
  } catch (err) {
    showEdError(err.message);
  } finally {
    busy(-1);
    renderCover();
  }
});

// Drag and drop onto the image areas.
function wireDrop(drop) {
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    const input = drop.querySelector('input');
    const dt = new DataTransfer();
    [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')).slice(0, 1).forEach((f) => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  });
}
document.querySelectorAll('.drop').forEach(wireDrop);

function showEdError(msg) {
  $('edError').textContent = msg;
  $('edError').hidden = false;
  if (/PIN/.test(msg)) lock();
}

// Drops empty blocks and trims text before saving.
function cleanContent(list) {
  const t = (v) => String(v || '').trim();
  return list.map((b) => {
    if (b.type === 'image') return b.url ? { type: 'image', url: b.url, w: b.w || null, h: b.h || null, caption: t(b.caption) } : null;
    if (b.type === 'pair') return b.urls.some(Boolean) ? { type: 'pair', urls: b.urls.filter(Boolean), caption: t(b.caption) } : null;
    if (b.type === 'quote') return t(b.text) ? { type: 'quote', text: t(b.text), by: t(b.by) } : null;
    return t(b.text) ? { type: b.type, text: t(b.text) } : null;
  }).filter(Boolean);
}

$('editor').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('edError').hidden = true;
  const title = $('fTitle').value.trim();
  const slug = slugify($('fSlug').value || title);
  if (!title) return showEdError('Give the project a title.');
  if (!slug) return showEdError('Give the project a web address (letters, numbers and dashes).');
  const year = $('fYear').value.trim();
  if (year && !(+year >= 1990 && +year <= 2100)) return showEdError('The year should be between 1990 and 2100.');
  if ($('fPublished').checked && !editing.cover_url) return showEdError('Add a cover image before showing the project on the website.');
  const project = {
    id: editing.id,
    title,
    slug,
    kind: $('fKind').value.trim(),
    year,
    summary: $('fSummary').value.trim(),
    content: cleanContent(editing.content),
    cover_url: editing.cover_url || '',
    published: $('fPublished').checked,
    sort: editing.id ? editing.sort : null
  };
  $('saveBtn').disabled = true;
  try {
    const { project: saved } = await rpc('studio_save', { project });
    editing = { ...saved, content: structuredClone(saved.content) };
    renderBlocks();
    slugTouched = true;
    $('fSlug').value = saved.slug;
    $('edTitle').textContent = `Edit: ${saved.title}`;
    $('deleteBtn').hidden = false;
    updateViewLink();
    toast(saved.published ? 'Saved. It is on the website.' : 'Saved as a draft.');
    await load();
  } catch (err) {
    showEdError(err.message);
  } finally {
    $('saveBtn').disabled = uploading > 0;
  }
});

$('cancelBtn').addEventListener('click', closeEditor);

$('deleteBtn').addEventListener('click', async () => {
  if (!editing || !editing.id) return;
  if (!confirm(`Delete "${editing.title}" and its images for good? This cannot be undone.`)) return;
  try {
    await rpc('studio_delete', { project: editing.id });
    toast('Deleted.');
    closeEditor();
    await load();
  } catch (err) {
    showEdError(err.message);
  }
});

$('newBtn').addEventListener('click', () => openEditor(null));

// ---------- PIN ----------
function lock() {
  pin = '';
  projects = [];
  editing = null;
  $('plist').replaceChildren();
  $('listView').hidden = true;
  $('editor').hidden = true;
  $('lockBtn').hidden = true;
  $('pinForm').hidden = false;
  $('pinInput').value = '';
  $('pinInput').focus();
}
$('lockBtn').addEventListener('click', lock);

$('pinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('pinForm').querySelector('button');
  btn.disabled = true;
  $('pinError').hidden = true;
  pin = $('pinInput').value.trim();
  try {
    await load();
    $('pinForm').hidden = true;
    $('listView').hidden = false;
    $('lockBtn').hidden = false;
  } catch (err) {
    pin = '';
    $('pinError').textContent = err.message;
    $('pinError').hidden = false;
  } finally {
    btn.disabled = false;
  }
});

$('coverSize').replaceWith(Object.assign(sizeLine('cover'), { id: 'coverSize' }));
$('sizeGuide').replaceChildren(
  ...[['Cover image', 'cover'], ['Image', 'image'], ['Two images', 'pair']].map(([name, k]) => {
    const li = el('li');
    li.append(el('b', null, `${name}: `), `${SIZES[k].best}. ${SIZES[k].note}`);
    return li;
  }),
  el('li', null, GENERAL)
);
$('kinds').replaceChildren(...STUDIO.services.map((s) => Object.assign(document.createElement('option'), { value: s })));
addEventListener('beforeunload', (e) => { if (uploading > 0) e.preventDefault(); });
