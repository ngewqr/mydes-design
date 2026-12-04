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
  if (file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('That file could not be read as an image.');
  const MAX = 2400;
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((r) => c.toBlob(r, type, 0.86));
  // Keep the original when shrinking does not help.
  return blob && blob.size < file.size ? blob : file;
}

async function upload(file) {
  const fd = new FormData();
  fd.append('pin', pin);
  const small = await shrink(file);
  fd.append('file', small, file.name);
  const res = await fetch(`${CONFIG.supabaseUrl}/functions/v1/studio-upload`, { method: 'POST', headers: HEADERS, body: fd });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.url) throw new Error((data && data.error) || 'The upload failed. Try again.');
  return data.url;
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
    ? { ...p, gallery: [...(p.gallery || [])] }
    : { id: null, title: '', slug: '', kind: '', year: new Date().getFullYear(), summary: '', body: '', cover_url: null, gallery: [], published: false };
  slugTouched = !!p;
  $('edTitle').textContent = p ? `Edit: ${p.title}` : 'New project';
  $('fTitle').value = editing.title;
  $('fSlug').value = editing.slug;
  $('fKind').value = editing.kind || '';
  $('fYear').value = editing.year || '';
  $('fSummary').value = editing.summary || '';
  $('fBody').value = editing.body || '';
  $('fPublished').checked = !!editing.published;
  $('deleteBtn').hidden = !p;
  $('edError').hidden = true;
  updateCount();
  renderCover();
  renderGallery();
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

function renderGallery() {
  $('gallery').replaceChildren(...editing.gallery.map((url, i) => {
    const li = el('li');
    const img = el('img');
    img.src = url;
    img.alt = '';
    const acts = el('div', 'g-actions');
    const mk = (label, aria, fn, disabled) => {
      const b = el('button', 'icon', label);
      b.type = 'button';
      b.disabled = disabled;
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', fn);
      return b;
    };
    const swap = (j) => { [editing.gallery[i], editing.gallery[j]] = [editing.gallery[j], editing.gallery[i]]; renderGallery(); };
    acts.append(
      mk('←', 'Move image earlier', () => swap(i - 1), i === 0),
      mk('→', 'Move image later', () => swap(i + 1), i === editing.gallery.length - 1),
      mk('✕', 'Remove image', () => { editing.gallery.splice(i, 1); renderGallery(); }, false)
    );
    li.append(img, acts);
    return li;
  }));
}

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
    editing.cover_url = await upload(file);
  } catch (err) {
    showEdError(err.message);
  } finally {
    busy(-1);
    renderCover();
  }
});

$('galleryFile').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  for (let i = 0; i < files.length; i++) {
    busy(1);
    $('galleryMsg').textContent = `Uploading ${i + 1} of ${files.length}…`;
    try {
      editing.gallery.push(await upload(files[i]));
      renderGallery();
    } catch (err) {
      showEdError(`${files[i].name}: ${err.message}`);
    } finally {
      busy(-1);
    }
  }
  $('galleryMsg').textContent = 'Add images';
});

// Drag and drop onto the image areas.
for (const drop of document.querySelectorAll('.drop')) {
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    const input = drop.querySelector('input');
    const dt = new DataTransfer();
    [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')).forEach((f) => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  });
}

function showEdError(msg) {
  $('edError').textContent = msg;
  $('edError').hidden = false;
  if (/PIN/.test(msg)) lock();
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
    body: $('fBody').value.trim(),
    cover_url: editing.cover_url || '',
    gallery: editing.gallery,
    published: $('fPublished').checked,
    sort: editing.id ? editing.sort : null
  };
  $('saveBtn').disabled = true;
  try {
    const { project: saved } = await rpc('studio_save', { project });
    editing = { ...saved, gallery: [...saved.gallery] };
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

$('kinds').replaceChildren(...STUDIO.services.map((s) => Object.assign(document.createElement('option'), { value: s })));
addEventListener('beforeunload', (e) => { if (uploading > 0) e.preventDefault(); });
