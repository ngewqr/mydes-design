// Uploads one image for a studio project, after checking the admin PIN.
// Called from /admin/projects.html with multipart form data: pin, file.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX = 10 * 1024 * 1024;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'Use POST.' }, 405);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply({ error: 'Send the image as form data.' }, 400);
  }
  const pin = String(form.get('pin') ?? '');
  const file = form.get('file');
  if (!(file instanceof File)) return reply({ error: 'No image was attached.' }, 400);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false }
  });
  const { data: pinError, error: rpcError } = await db.rpc('studio_pin_error', { pin });
  if (rpcError) return reply({ error: 'Could not check the PIN. Try again.' }, 500);
  if (pinError) return reply({ error: pinError }, 403);

  const ext = TYPES[file.type];
  if (!ext) return reply({ error: 'Use a JPG, PNG, WebP or GIF image.' }, 400);
  if (file.size > MAX) return reply({ error: 'That image is over 10 MB.' }, 400);

  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from('studio-images').upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false
  });
  if (error) return reply({ error: 'The upload failed. Try again.' }, 500);
  const { data } = db.storage.from('studio-images').getPublicUrl(path);
  return reply({ url: data.publicUrl });
});
