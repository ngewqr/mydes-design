// Admin home: sign in (passkey, PIN or invite code), then links to the editors and the list of
// people and devices that have access.
import {
  addPasskey, clearSession, passkeysWork, rpc, saveSession, session, signInWithPasskey, signOut, toast
} from '/admin/auth.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const when = (iso) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
let access = null;

// Only go back to a page inside /admin/ after signing in.
function afterSignIn() {
  const next = new URLSearchParams(location.search).get('next') || '';
  if (/^\/admin\/[\w-]+\.html$/.test(next)) location.replace(next);
  else showHome();
}

function err(id, msg) {
  $(id).textContent = msg || '';
  $(id).hidden = !msg;
}

async function busy(btn, fn) {
  btn.disabled = true;
  try { await fn(); } finally { btn.disabled = false; }
}

// ---------- Signed out ----------
function showSignIn(pinEnabled = true) {
  $('signin').hidden = false;
  $('home').hidden = $('access').hidden = $('signOutBtn').hidden = true;
  const can = passkeysWork();
  $('passkeyBtn').hidden = !can;
  $('noPasskeys').hidden = can;
  $('setupLink').hidden = !can;
  $('pinForm').hidden = $('pinOr').hidden = !pinEnabled;
  if (!can) $('pinOr').hidden = true;
}

$('passkeyBtn').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  err('signinError');
  try {
    await signInWithPasskey();
    afterSignIn();
  } catch (x) {
    err('signinError', x.message);
  }
}));

$('pinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.submitter || $('pinForm').querySelector('button'), async () => {
    err('signinError');
    try {
      const s = await rpc('admin_pin_sign_in', {}, $('pinInput').value.trim());
      saveSession(s);
      $('pinInput').value = '';
      afterSignIn();
    } catch (x) {
      err('signinError', x.message);
    }
  });
});

$('setupLink').addEventListener('click', () => {
  $('inviteForm').hidden = false;
  $('setupLink').hidden = true;
  $('inviteCode').focus();
});

$('inviteForm').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.submitter || $('inviteForm').querySelector('button'), async () => {
    err('signinError');
    try {
      await addPasskey({ name: $('inviteName').value.trim(), invite: $('inviteCode').value.trim() });
      toast('Passkey set up. Next time, sign in with it.');
      afterSignIn();
    } catch (x) {
      err('signinError', x.message);
    }
  });
});

// ---------- Signed in ----------
async function showHome() {
  $('signin').hidden = true;
  $('home').hidden = $('access').hidden = $('signOutBtn').hidden = false;
  await loadAccess();
}

// One line of numbers under each tile, with the orange dot when something is reported.
function stat(id, text, alert) {
  const s = $(id);
  s.replaceChildren(el('span', alert ? 'dot' : 'dot off'), text);
  s.classList.toggle('alert', !!alert);
}

function loadStats() {
  const n = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
  rpc('studio_list', {}).then(({ projects = [] }) => {
    const live = projects.filter((p) => p.published).length;
    stat('statProjects', projects.length ? `${n(projects.length, 'project')} · ${live} on the website` : 'No projects yet');
  }).catch(() => {});
  for (const [id, fn, key, word, place] of [
    ['statOrnaments', 'admin_list', 'ornaments', 'ornament', 'on the tree'],
    ['statPapercuts', 'admin_papercuts', 'papercuts', 'paper-cut', 'on the window']
  ]) {
    rpc(fn, {}).then((data) => {
      const rows = data[key] || [];
      const on = rows.filter((r) => !r.hidden).length;
      const reported = rows.filter((r) => r.report_count > 0).length;
      stat(id, reported ? `${reported} reported · ${on} ${place}` : rows.length ? `${on} ${place} · none reported` : `No ${word}s yet`, reported);
    }).catch(() => {});
  }
}

async function loadAccess() {
  err('accessError');
  try {
    access = await rpc('admin_access');
  } catch (x) {
    if (!session()) return showSignIn();
    return err('accessError', x.message);
  }
  $('hello').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  loadStats();

  $('people').replaceChildren(...access.passkeys.map((p) => {
    const li = el('li');
    const who = el('div', 'who');
    who.append(el('b', null, p.name + (p.id === access.me_id ? ' (you, this device)' : '')));
    who.append(el('div', null, `Added ${when(p.created_at)}${p.last_used_at ? ` · last sign-in ${when(p.last_used_at)}` : ''}`));
    const rm = el('button', 'btn danger sm', 'Remove');
    rm.type = 'button';
    rm.addEventListener('click', () => removePasskey(p, rm));
    li.append(who, rm);
    return li;
  }));
  if (!access.passkeys.length) $('people').append(el('li', 'hint', 'No passkeys yet.'));

  $('invites').replaceChildren(...access.invites.map((i) => {
    const li = el('li');
    const who = el('div', 'who');
    who.append(el('b', null, `Invite for ${i.name}`), el('div', null, `Unused · works until ${when(i.expires_at)}`));
    li.append(who);
    return li;
  }));

  // Signed in with the PIN (no passkey): offer to set one up here.
  $('addHere').hidden = !!access.me_id || !passkeysWork();

  $('pinState').textContent = access.pin_enabled
    ? 'On. Anyone with the PIN can sign in. Once everyone has a passkey, turn it off.'
    : 'Off. Only passkeys can sign in.';
  $('pinToggle').textContent = access.pin_enabled ? 'Turn off' : 'Turn on';
  $('pinChange').hidden = !access.pin_enabled;
}

async function removePasskey(p, btn) {
  const mine = p.id === access.me_id;
  const q = mine
    ? 'Remove the passkey on this device? You will be signed out.'
    : `Remove ${p.name}? That passkey will no longer be able to sign in.`;
  if (!confirm(q)) return;
  await busy(btn, async () => {
    try {
      await rpc('admin_remove_passkey', { passkey: p.id });
      if (mine) { clearSession(); location.replace('/admin/'); return; }
      toast('Removed.');
      await loadAccess();
    } catch (x) {
      err('accessError', x.message);
    }
  });
}

$('addHereForm').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.submitter || $('addHereForm').querySelector('button'), async () => {
    err('accessError');
    try {
      // The current sign-in proves who is asking; the new passkey gets a fresh sign-in.
      const old = session().token;
      await addPasskey({ name: $('addHereName').value.trim(), pin: old });
      await rpc('admin_sign_out', {}, old).catch(() => {});
      toast('Passkey added. Sign in with it next time.');
      await loadAccess();
    } catch (x) {
      if (!session()) return showSignIn(access && access.pin_enabled);
      err('accessError', x.message);
    }
  });
});

$('inviteMake').addEventListener('submit', (e) => {
  e.preventDefault();
  busy(e.submitter || $('inviteMake').querySelector('button'), async () => {
    err('accessError');
    try {
      const { code } = await rpc('admin_invite', { name: $('inviteFor').value.trim() });
      $('inviteCodeOut').textContent = code;
      $('inviteOut').hidden = false;
      $('inviteFor').value = '';
      await loadAccess();
    } catch (x) {
      err('accessError', x.message);
    }
  });
});

$('pinToggle').addEventListener('click', (e) => busy(e.currentTarget, async () => {
  err('accessError');
  const turnOn = !access.pin_enabled;
  if (!turnOn && !confirm('Turn PIN sign-in off? After this, only passkeys can sign in.')) return;
  try {
    await rpc('admin_set_pin_enabled', { enabled: turnOn });
    toast(turnOn ? 'PIN sign-in is on.' : 'PIN sign-in is off.');
    await loadAccess();
  } catch (x) {
    err('accessError', x.message);
  }
}));

$('changeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('newPin').value.trim();
  const msg = $('changeMsg');
  msg.className = 'hint';
  if (a !== $('newPin2').value.trim()) {
    msg.textContent = 'The two PINs do not match.';
    msg.className = 'error';
    return;
  }
  try {
    await rpc('admin_change_pin', { new_pin: a });
    $('changeForm').reset();
    msg.textContent = 'PIN changed. Use the new one next time.';
  } catch (x) {
    msg.textContent = x.message;
    msg.className = 'error';
  }
});

$('signOutBtn').addEventListener('click', signOut);

// ---------- Start ----------
if (session()) showHome();
else {
  showSignIn(true);
  // Hide the PIN form when PIN sign-in is off. Asking costs nothing: an empty PIN is not counted.
  rpc('admin_pin_status', {}, '').then((r) => showSignIn(r.enabled)).catch(() => {});
}
