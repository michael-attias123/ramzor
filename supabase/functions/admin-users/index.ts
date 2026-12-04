// admin-users: what the manager's screen ("משתמשים") needs the service role
// for: creating a login, setting someone's password, deleting a login. Only a
// manager (public.app_admins) may call it. Giving and taking away classes and
// school roles is in the admin_* SQL functions (supabase/migrations/).
// A new user may get a school role (principal, counselor: every class, read
// only) at once; a teacher needs a class, a school role doesn't.
//
// The caller's token is checked here (verify_jwt is off in config.toml, which
// is what Supabase asks for with its newer signing keys). Every answer that
// is not a success is { error: <one Hebrew sentence> }.
import { createClient } from 'npm:@supabase/supabase-js@2.119.2'
import { MIN_PASSWORD, toLoginEmail, usernameProblem } from '../_shared/login.mjs'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}
const fail = (status: number, error: string) => reply(status, { error })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function passwordProblem(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    return `הסיסמה צריכה להיות באורך ${MIN_PASSWORD} תווים לפחות.`
  }
  // bcrypt reads 72 bytes at most; a Hebrew letter takes two.
  if (new TextEncoder().encode(password).length > 72) return 'הסיסמה ארוכה מדי.'
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return fail(405, 'בקשה לא תקינה.')

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const caller = token ? await admin.auth.getUser(token) : null
  const me = caller?.data.user
  if (!me) return fail(401, 'צריך להתחבר מחדש.')
  const isAdmin = await admin.from('app_admins').select('user_id').eq('user_id', me.id).maybeSingle()
  if (isAdmin.error) return fail(500, 'משהו השתבש. נסו שוב.')
  if (!isAdmin.data) return fail(403, 'רק מנהלים יכולים לנהל משתמשים.')

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return fail(400, 'בקשה לא תקינה.')
  }

  switch (body.action) {
    case 'create': {
      const username = String(body.username ?? '').trim().normalize('NFC')
      const className = String(body.className ?? '').trim()
      const role = body.role == null || body.role === '' ? null : String(body.role)
      const problem = usernameProblem(username) ?? passwordProblem(body.password)
      if (problem) return fail(400, problem)
      if (role !== null && role !== 'principal' && role !== 'counselor') return fail(400, 'בקשה לא תקינה.')
      if (className.length > 40) return fail(400, 'שם הכיתה ארוך מדי (עד 40 תווים).')
      if (!className && !role) return fail(400, 'צריך לבחור כיתה.')

      const created = await admin.auth.admin.createUser({
        email: toLoginEmail(username),
        password: body.password as string,
        email_confirm: true,
        user_metadata: { username },
      })
      if (created.error || !created.data.user) {
        const code = (created.error as { code?: string } | null)?.code
        if (code === 'email_exists' || code === 'user_already_exists') return fail(409, 'כבר יש משתמש בשם הזה.')
        if (code === 'weak_password') return fail(400, 'הסיסמה חלשה מדי. בחרו סיסמה אחרת.')
        return fail(500, 'לא הצלחנו ליצור את המשתמש. נסו שוב.')
      }
      const userId = created.data.user.id
      if (role) {
        const given = await admin.from('school_roles').insert({ user_id: userId, role, granted_by: me.id })
        if (given.error) {
          // No half-made user: without the role they could sign in to nothing.
          await admin.auth.admin.deleteUser(userId)
          return fail(500, 'לא הצלחנו לתת למשתמש את התפקיד. נסו שוב.')
        }
      }
      if (className) {
        const granted = await admin.rpc('add_class_teacher', { p_user_id: userId, p_class_name: className })
        if (granted.error) {
          await admin.auth.admin.deleteUser(userId)
          return fail(500, 'לא הצלחנו לשייך את המשתמש לכיתה. נסו שוב.')
        }
      }
      return reply(200, { user_id: userId })
    }

    case 'set_password': {
      const userId = String(body.userId ?? '')
      if (!UUID.test(userId)) return fail(400, 'בקשה לא תקינה.')
      const problem = passwordProblem(body.password)
      if (problem) return fail(400, problem)
      const updated = await admin.auth.admin.updateUserById(userId, { password: body.password as string })
      if (updated.error) {
        const code = (updated.error as { code?: string }).code
        if (code === 'weak_password') return fail(400, 'הסיסמה חלשה מדי. בחרו סיסמה אחרת.')
        if (code === 'user_not_found') return fail(404, 'המשתמש הזה כבר לא קיים.')
        return fail(500, 'לא הצלחנו לשנות את הסיסמה. נסו שוב.')
      }
      return reply(200, { ok: true })
    }

    case 'delete': {
      const userId = String(body.userId ?? '')
      if (!UUID.test(userId)) return fail(400, 'בקשה לא תקינה.')
      if (userId === me.id) return fail(400, 'אי אפשר למחוק את המשתמש שאתם מחוברים איתו.')
      // The user's class links and manager row go with them (on delete cascade);
      // the classes and their data stay.
      const deleted = await admin.auth.admin.deleteUser(userId)
      if (deleted.error) return fail(500, 'לא הצלחנו למחוק את המשתמש. נסו שוב.')
      return reply(200, { ok: true })
    }

    default:
      return fail(400, 'בקשה לא תקינה.')
  }
})
