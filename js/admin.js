// Ornament list page: every ornament on the tree, behind a PIN.
// The PIN is checked inside the database (supabase/admin.sql); this page only keeps it in memory.
import { CONFIG } from './config.js';
import { KIND_LABEL, SHAPES } from './ornaments.js';
import { OrnamentPreview } from './preview.js';

const $ = (id) => document.getElementById(id);
let pin = '';
let rows = [];
let filter = 'all';
let preview = null;
const thumbCache = new Map();
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

// The preview frames the whole editor stage; zoom in on the ornament for a small thumbnail.
function cropCentre(dataUrl, part) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 152;
      const w = im.width * part;
      c.getContext('2d').drawImage(im, (im.width - w) / 2, (im.height - w) / 2, w, w, 0, 0, 152, 152);
      resolve(c.toDataURL('image/png'));
    };
    im.onerror = () => resolve(dataUrl);
    im.src = dataUrl;
  });
}

async function rpc(name, body) {
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: CONFIG.supabaseAnonKey,
      Authorization: `Bearer ${CONFIG.supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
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
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}

function kindLabel(r) {
  if (r.kind === 'shape') {
    const s = SHAPES.find(([id]) => id === (r.spec && r.spec.shape));
    return s ? `Shape: ${s[1]}` : 'Shape';
  }
  return KIND_LABEL[r.kind] || r.kind;
}

const when = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function visibleRows() {
  if (filter === 'visible') return rows.filter((r) => !r.hidden);
  if (filter === 'hidden') return rows.filter((r) => r.hidden);
  if (filter === 'reported') return rows.filter((r) => r.report_count > 0);
  return rows;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function render() {
  const onTree = rows.filter((r) => !r.hidden).length;
  const reported = rows.filter((r) => r.report_count > 0).length;
  $('summary').textContent = `${rows.length} ornament${rows.length === 1 ? '' : 's'} in total · ${onTree} on the tree · ${reported} reported`;
  const list = $('list');
  list.replaceChildren();
  const shown = visibleRows();
  $('empty').hidden = shown.length > 0;
  for (const r of shown) {
    const li = el('li', `o-item${r.hidden ? ' is-hidden' : ''}`);
    const img = el('img', 'o-thumb');
    img.alt = '';
    img.width = img.height = 76;
    // Photos and paintings show the uploaded picture itself, which is what needs checking.
    if (r.image_url) {
      img.src = r.image_url;
      img.classList.add('photo');
    } else if (thumbCache.has(r.id)) img.src = thumbCache.get(r.id);
    else {
      img.src = BLANK;
      img.dataset.pending = r.id;
    }
    li.append(img);

    const body = el('div', 'o-body');
    const top = el('div', 'o-top');
    top.append(el('span', 'o-kind', kindLabel(r)));
    top.append(el('span', 'muted small', `Spot ${r.slot + 1} · ${when(r.created_at)}`));
    if (r.hidden) top.append(el('span', 'badge', 'Hidden'));
    if (r.report_count > 0) top.append(el('span', 'badge warn', `${r.report_count} report${r.report_count === 1 ? '' : 's'}`));
    body.append(top);
    body.append(el('p', 'o-from', r.from_name ? `From ${r.from_name}` : 'No name given'));
    if (r.kind === 'name' && r.spec && r.spec.name) body.append(el('p', 'muted small', `Lettered: ${r.spec.name}`));
    body.append(r.note ? el('p', 'o-note', r.note) : el('p', 'o-note empty small', 'No note'));

    const actions = el('div', 'o-actions');
    const hideBtn = el('button', 'btn tonal sm', r.hidden ? 'Put back on the tree' : 'Hide');
    hideBtn.type = 'button';
    hideBtn.addEventListener('click', () => setHidden(r, !r.hidden, hideBtn));
    const delBtn = el('button', 'btn danger sm', 'Delete');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => remove(r, delBtn));
    actions.append(hideBtn, delBtn);
    if (r.image_url) {
      const a = el('a', 'btn tonal sm', 'Open image');
      a.href = r.image_url;
      a.target = '_blank';
      a.rel = 'noopener';
      actions.append(a);
    }
    body.append(actions);
    li.append(body);
    list.append(li);
  }
  fillThumbs();
}

// Renders thumbnails one at a time with a single 3D preview, so a long list stays light.
async function fillThumbs() {
  if (fillThumbs.running) return;
  fillThumbs.running = true;
  try {
    let img;
    while ((img = document.querySelector('img.o-thumb[data-pending]'))) {
      const id = img.dataset.pending;
      delete img.dataset.pending;
      const r = rows.find((x) => x.id === id);
      if (!r) continue;
      if (!preview) {
        const c = document.createElement('canvas');
        c.width = c.height = 200;
        preview = new OrnamentPreview(c, { year: CONFIG.year });
      }
      const shot = await preview.snapshot(r.kind, r.spec || {}, null, 240, r.kind === 'name' ? 600 : 120);
      const src = await cropCentre(shot, 0.55);
      thumbCache.set(id, src);
      img.src = src;
    }
  } catch (e) {
    /* thumbnails are a nicety; the list still works without them */
  } finally {
    fillThumbs.running = false;
  }
}

async function load() {
  $('listError').hidden = true;
  const data = await rpc('admin_list', {});
  rows = data.ornaments || [];
  render();
}

async function setHidden(r, hide, btn) {
  btn.disabled = true;
  try {
    await rpc('admin_set_hidden', { ornament: r.id, hide });
    toast(hide ? 'Hidden from the tree.' : 'Back on the tree.');
    await load();
  } catch (e) {
    showListError(e.message);
    btn.disabled = false;
  }
}

async function remove(r, btn) {
  const who = r.from_name ? ` from ${r.from_name}` : '';
  if (!confirm(`Delete this ${kindLabel(r).toLowerCase()}${who} for good? This cannot be undone.`)) return;
  btn.disabled = true;
  try {
    await rpc('admin_delete', { ornament: r.id });
    thumbCache.delete(r.id);
    toast('Deleted.');
    await load();
  } catch (e) {
    showListError(e.message);
    btn.disabled = false;
  }
}

function showListError(msg) {
  $('listError').textContent = msg;
  $('listError').hidden = false;
  if (/PIN/.test(msg)) lock();
}

function lock() {
  pin = '';
  rows = [];
  $('list').replaceChildren();
  $('listView').hidden = true;
  $('pinForm').hidden = false;
  $('pinInput').value = '';
  $('pinInput').focus();
}

function exportCsv() {
  const cols = ['created_at', 'kind', 'from_name', 'note', 'slot', 'hidden', 'report_count', 'image_url', 'id'];
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    // Cells starting with these characters would run as formulas in a spreadsheet.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [cols.join(',')].concat(rows.map((r) => cols.map((c) => esc(c === 'slot' ? r.slot + 1 : r[c])).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mydes-ornaments-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('pinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter || $('pinForm').querySelector('button');
  btn.disabled = true;
  $('pinError').hidden = true;
  pin = $('pinInput').value.trim();
  try {
    await load();
    $('pinForm').hidden = true;
    $('listView').hidden = false;
  } catch (err) {
    pin = '';
    $('pinError').textContent = err.message;
    $('pinError').hidden = false;
  } finally {
    btn.disabled = false;
  }
});

$('filters').addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  filter = b.dataset.filter;
  $('filters').querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  render();
});

$('refreshBtn').addEventListener('click', () => load().then(() => toast('Up to date.')).catch((e) => showListError(e.message)));
$('exportBtn').addEventListener('click', exportCsv);
$('lockBtn').addEventListener('click', lock);

$('changeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('newPin').value.trim();
  const b = $('newPin2').value.trim();
  const msg = $('changeMsg');
  msg.className = 'small';
  if (a !== b) {
    msg.textContent = 'The two PINs do not match.';
    msg.classList.add('error');
    return;
  }
  try {
    await rpc('admin_change_pin', { new_pin: a });
    pin = a;
    $('changeForm').reset();
    msg.textContent = 'PIN changed. Use the new one next time.';
  } catch (err) {
    msg.textContent = err.message;
    msg.classList.add('error');
  }
});
