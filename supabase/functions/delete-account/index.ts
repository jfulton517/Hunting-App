// Supabase Edge Function: permanently delete the signed-in user's account (required by the
// App Store). Removes their trail-cam and hunt photos from storage, then deletes the login;
// every table row the user owns is removed with it (all tables cascade on auth.users).
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // Who is asking: only the signed-in user can delete their own account.
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: who, error: whoErr } = await asUser.auth.getUser();
  if (whoErr || !who.user) return json({ error: 'Not signed in' }, 401);
  const uid = who.user.id;

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body */
  }
  if (body.confirm !== 'DELETE') return json({ error: 'Confirmation missing' }, 400);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // 1) Photos: everything under the user's folder in the trailcam bucket.
  let removed = 0;
  for (;;) {
    const { data: files, error } = await admin.storage.from('trailcam').list(uid, { limit: 1000 });
    if (error) return json({ error: `Couldn't list photos: ${error.message}` }, 500);
    if (!files?.length) break;
    const paths = files.map((f) => `${uid}/${f.name}`);
    const { error: rmErr } = await admin.storage.from('trailcam').remove(paths);
    if (rmErr) return json({ error: `Couldn't delete photos: ${rmErr.message}` }, 500);
    removed += paths.length;
    if (files.length < 1000) break;
  }

  // 2) The login itself; places, stands, cameras, bucks, photos, hunts, tracks, marks, alerts,
  //    sharing and settings rows all cascade with it.
  const { error: delErr } = await admin.auth.admin.deleteUser(uid);
  if (delErr) return json({ error: `Couldn't delete the account: ${delErr.message}` }, 500);

  return json({ ok: true, photos_removed: removed });
});
