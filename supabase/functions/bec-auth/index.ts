// Supabase Edge Function "bec-auth": creates / resets student passwords. Runs on the server with the service key.
// Deploy: Supabase > Edge Functions > Deploy a new function > name: swift-api (must equal CFG.FUNC in js/config.js) > paste this file.
// Turn "Verify JWT" OFF: the new sb_publishable_ keys are not JWTs, and this function checks the teacher itself (getUser + role) and the student by token.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DOMAIN = 'students.bec-deesa.in';            // must be the same as Auth.DOMAIN in js/auth.js
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: cors });
const fail = (m: string, status = 400) => out({ error: m }, status);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const b = await req.json();
    const pw = String(b.password || '');
    if (pw.length < 6) return fail('Password must be at least 6 characters');

    const makeUser = async (s: { id: number; student_code: string }) => {
      const email = `${s.student_code}@${DOMAIN}`.toLowerCase();
      const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, app_metadata: { role: 'student', student_id: s.id } });
      if (error) throw new Error('Could not create the account: ' + error.message);
      const up = await admin.from('students').update({ auth_uid: data.user!.id }).eq('id', s.id);
      if (up.error) throw new Error(up.error.message);
      await admin.from('student_claims').delete().eq('student_id', s.id);
    };

    // 1) student sets own password after the teacher approved the request
    if (b.action === 'student_set_password') {
      const { data: s } = await admin.from('students').select('id,student_code,approved,deleted_at,auth_uid').eq('id', b.id).maybeSingle();
      const { data: c } = await admin.from('student_claims').select('token').eq('student_id', b.id).maybeSingle();
      if (!s || !c || c.token !== b.token || s.deleted_at) return fail('This request is not valid', 403);
      if (!s.approved || !s.student_code) return fail('The teacher has not approved this yet', 403);
      if (s.auth_uid) return fail('Password is already set. Please log in.', 409);
      await makeUser(s);
      return out({ ok: true, code: s.student_code });
    }

    // 2) teacher sets / resets a student's password
    if (b.action === 'teacher_set_password') {
      const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
      const { data: u } = await admin.auth.getUser(jwt);
      if (!u?.user || u.user.app_metadata?.role !== 'teacher') return fail('Only the teacher can do this', 403);
      const { data: s } = await admin.from('students').select('id,student_code,approved,deleted_at,auth_uid').eq('id', b.student_id).maybeSingle();
      if (!s || s.deleted_at || !s.approved || !s.student_code) return fail('Student is not approved', 404);
      if (s.auth_uid) { const r = await admin.auth.admin.updateUserById(s.auth_uid, { password: pw }); if (r.error) return fail(r.error.message); }
      else await makeUser(s);
      return out({ ok: true });
    }
    return fail('Unknown action');
  } catch (e) { return fail((e as Error).message || 'Server error', 500); }
});
