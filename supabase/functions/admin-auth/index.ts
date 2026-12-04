// Passkey sign-in for the MYDES admin area (bymydes.com/admin/).
// POST JSON { action, ... }:
//   register-options { name, pin | invite }  -> start setting up a passkey (needs the PIN, an invite
//                                               code, or an existing sign-in token in `pin`)
//   register-verify  { challengeId, response } -> save the passkey, return a sign-in token
//   login-options    {}                       -> start a passkey sign-in
//   login-verify     { challengeId, response } -> check the passkey, return a sign-in token
import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from 'npm:@simplewebauthn/server@13.3.3';

// The sites allowed to use passkeys, and the passkey domain for each.
const SITES: Record<string, string> = {
  'https://bymydes.com': 'bymydes.com',
  'https://www.bymydes.com': 'bymydes.com'
};
const SESSION_HOURS = 12;
const CHALLENGE_MINUTES = 5;

const CORS = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin'
};

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false }
});

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function sha256(text: string) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function newSession(passkeyId: string) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_HOURS * 3600e3).toISOString();
  const { error } = await db.from('admin_sessions').insert({ token_hash: await sha256(token), passkey_id: passkeyId, expires_at: expires });
  if (error) throw new Error('Could not start the session.');
  return { token, expires_at: expires };
}

async function takeChallenge(id: string, kind: string) {
  const { data } = await db.from('admin_challenges').delete().eq('id', id).eq('kind', kind).select().maybeSingle();
  if (!data || Date.now() - new Date(data.created_at).getTime() > CHALLENGE_MINUTES * 60e3) {
    throw new Error('That took too long. Try again.');
  }
  return data;
}

async function tidy() {
  const old = new Date(Date.now() - CHALLENGE_MINUTES * 60e3).toISOString();
  await db.from('admin_challenges').delete().lt('created_at', old);
  await db.from('admin_sessions').delete().lt('expires_at', new Date().toISOString());
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const rpID = SITES[origin];
  const headers = { ...CORS, 'Access-Control-Allow-Origin': rpID ? origin : 'https://bymydes.com', 'Content-Type': 'application/json' };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
  if (!rpID) return reply({ error: 'Passkeys only work on bymydes.com.' }, 403);

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return reply({ error: 'Bad request.' }, 400);
  }

  try {
    await tidy();

    if (body.action === 'register-options') {
      const name = String(body.name ?? '').trim().slice(0, 60);
      if (!name) return reply({ error: 'Give this passkey a name, such as your name and device.' }, 400);
      let inviteHash: string | null = null;
      if (body.invite) {
        inviteHash = await sha256(String(body.invite).trim().toUpperCase());
        const { data: inv } = await db.from('admin_invites').select('*').eq('code_hash', inviteHash).maybeSingle();
        if (!inv || inv.used_at || new Date(inv.expires_at) < new Date()) return reply({ error: 'That invite code is wrong or has expired.' }, 403);
      } else {
        const { data: pinError, error } = await db.rpc('studio_pin_error', { pin: String(body.pin ?? '') });
        if (error) return reply({ error: 'Could not check. Try again.' }, 500);
        if (pinError) return reply({ error: pinError }, 403);
      }
      const { data: existing } = await db.from('admin_passkeys').select('credential_id, transports');
      const options = await generateRegistrationOptions({
        rpName: 'MYDES admin',
        rpID,
        userName: name,
        userDisplayName: name,
        attestationType: 'none',
        excludeCredentials: (existing ?? []).map((c) => ({ id: c.credential_id, transports: c.transports })),
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
      });
      const { data: ch, error } = await db.from('admin_challenges')
        .insert({ challenge: options.challenge, kind: 'register', name, invite_hash: inviteHash }).select('id').single();
      if (error) throw new Error('Could not start. Try again.');
      return reply({ options, challengeId: ch.id });
    }

    if (body.action === 'register-verify') {
      const ch = await takeChallenge(String(body.challengeId ?? ''), 'register');
      const result = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: ch.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true
      });
      if (!result.verified) return reply({ error: 'The passkey could not be checked.' }, 400);
      if (ch.invite_hash) {
        // Use the invite once, and only if it is still unused.
        const { data: used } = await db.from('admin_invites').update({ used_at: new Date().toISOString() })
          .eq('code_hash', ch.invite_hash).is('used_at', null).select('code_hash');
        if (!used?.length) return reply({ error: 'That invite code has already been used.' }, 403);
      }
      const c = result.registrationInfo.credential;
      const { data: pk, error } = await db.from('admin_passkeys').insert({
        name: ch.name,
        credential_id: c.id,
        public_key: b64url(c.publicKey),
        counter: c.counter,
        transports: c.transports ?? [],
        last_used_at: new Date().toISOString()
      }).select('id, name').single();
      if (error) return reply({ error: 'This passkey is already set up.' }, 409);
      return reply({ ...(await newSession(pk.id)), name: pk.name });
    }

    if (body.action === 'login-options') {
      const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
      const { data: ch, error } = await db.from('admin_challenges')
        .insert({ challenge: options.challenge, kind: 'login' }).select('id').single();
      if (error) throw new Error('Could not start. Try again.');
      return reply({ options, challengeId: ch.id });
    }

    if (body.action === 'login-verify') {
      const ch = await takeChallenge(String(body.challengeId ?? ''), 'login');
      const credId = String(body.response?.id ?? '');
      const { data: pk } = await db.from('admin_passkeys').select('*').eq('credential_id', credId).maybeSingle();
      if (!pk) return reply({ error: 'This passkey is not set up here, or it was removed.' }, 403);
      const result = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: ch.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: { id: pk.credential_id, publicKey: fromB64url(pk.public_key), counter: Number(pk.counter), transports: pk.transports }
      });
      if (!result.verified) return reply({ error: 'The passkey could not be checked.' }, 403);
      await db.from('admin_passkeys').update({ counter: result.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq('id', pk.id);
      return reply({ ...(await newSession(pk.id)), name: pk.name });
    }

    return reply({ error: 'Unknown action.' }, 400);
  } catch (e) {
    return reply({ error: e instanceof Error ? e.message : 'Something went wrong.' }, 400);
  }
});
