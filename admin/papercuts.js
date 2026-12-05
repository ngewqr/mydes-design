// Paper-cut list (/admin/papercuts.html): every paper-cut on the Chinese New Year window.
// Sign-in is handled by /admin/auth.js; every change is checked inside the database (supabase/cny.sql).
import { renderCut, valid } from '/js/cny/cut.js';
import { requireSession, rpc, signOut, toast } from '/admin/auth.js';

await requireSession();

const $ = (id) => document.getElementById(id);
let rows = [];
let filter = 'all';
const thumbs = new Map();

const when = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const EMPTY = {
  all: 'No paper-cuts yet.',
  visible: 'Nothing on the window right now.',
  reported: 'Nothing reported. Reported paper-cuts show up here.',
  hidden: 'Nothing hidden.'
};

// "20 paper-cuts · 20 on the window · 0 reported", with the orange dot when something is reported.
function summarize(total, on, reported) {
  const s = $('summary');
  s.replaceChildren();
  if (reported) s.append(el('span', 'dot'));
  s.append(`${total} paper-cut${total === 1 ? '' : 's'} · ${on} on the window · ${reported} reported`);
}

function visibleRows() {
  if (filter === 'visible') return rows.filter((r) => !r.hidden);
  if (filter === 'hidden') return rows.filter((r) => r.hidden);
  if (filter === 'reported') return rows.filter((r) => r.report_count > 0);
  return rows;
}

function thumb(r) {
  if (!thumbs.has(r.id)) thumbs.set(r.id, valid(r.spec) ? renderCut(r.spec, 152).toDataURL('image/png') : '');
  return thumbs.get(r.id);
}

function render() {
  const on = rows.filter((r) => !r.hidden).length;
  const reported = rows.filter((r) => r.report_count > 0).length;
  summarize(rows.length, on, reported);
  const shown = visibleRows();
  $('empty').hidden = shown.length > 0;
  $('empty').textContent = EMPTY[filter];
  $('list').replaceChildren(...shown.map((r) => {
    const li = el('li', `o-item${r.hidden ? ' is-hidden' : ''}`);
    const img = el('img', 'o-thumb cut');
    img.alt = '';
    img.width = img.height = 76;
    img.src = thumb(r);
    const body = el('div', 'o-body');
    const top = el('div', 'o-top');
    top.append(el('span', 'o-kind', `${r.spec && r.spec.n}-fold ${r.spec && r.spec.paper === 'square' ? 'square' : 'round'}`));
    top.append(el('span', 'muted small', `Pane ${r.pane + 1} · ${when(r.created_at)}`));
    if (r.hidden) top.append(el('span', 'badge', 'Hidden'));
    if (r.report_count > 0) top.append(el('span', 'badge warn', `${r.report_count} report${r.report_count === 1 ? '' : 's'}`));
    body.append(top, el('p', 'o-from', `From ${r.from_name}`));
    body.append(r.wish ? el('p', 'o-note', r.wish) : el('p', 'o-note empty small', 'No wish'));
    const actions = el('div', 'o-actions');
    const hide = el('button', 'btn tonal sm', r.hidden ? 'Put back on the window' : 'Hide');
    hide.type = 'button';
    hide.addEventListener('click', () => setHidden(r, !r.hidden, hide));
    const del = el('button', 'btn danger sm', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => remove(r, del));
    const view = el('a', 'btn tonal sm', 'See on the window');
    view.href = `/cny2027/?c=${r.id}`;
    view.target = '_blank';
    view.rel = 'noopener';
    actions.append(hide, del);
    if (!r.hidden) actions.append(view);
    body.append(actions);
    li.append(img, body);
    return li;
  }));
}

async function load() {
  $('listError').hidden = true;
  const data = await rpc('admin_papercuts', {});
  rows = data.papercuts || [];
  render();
}

function showListError(msg) {
  $('listError').textContent = msg;
  $('listError').hidden = false;
}

async function setHidden(r, hide, btn) {
  btn.disabled = true;
  try {
    await rpc('admin_papercut_hidden', { papercut: r.id, hide });
    toast(hide ? 'Hidden from the window.' : 'Back on the window.');
    await load();
  } catch (e) {
    showListError(e.message);
    btn.disabled = false;
  }
}

async function remove(r, btn) {
  if (!confirm(`Delete this paper-cut from ${r.from_name} for good? This cannot be undone.`)) return;
  btn.disabled = true;
  try {
    await rpc('admin_papercut_delete', { papercut: r.id });
    toast('Deleted.');
    await load();
  } catch (e) {
    showListError(e.message);
    btn.disabled = false;
  }
}

function exportCsv() {
  const cols = ['created_at', 'from_name', 'wish', 'pane', 'hidden', 'report_count', 'id'];
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // keep spreadsheets from running cells as formulas
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [cols.join(',')].concat(rows.map((r) => cols.map((c) => esc(c === 'pane' ? r.pane + 1 : r[c])).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `mydes-papercuts-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('filters').addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  filter = b.dataset.filter;
  $('filters').querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  render();
});
$('refreshBtn').addEventListener('click', () => load().then(() => toast('Up to date.')).catch((e) => showListError(e.message)));
$('exportBtn').addEventListener('click', exportCsv);
$('signOutBtn').addEventListener('click', signOut);

load().catch((e) => showListError(e.message));
