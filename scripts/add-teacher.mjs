#!/usr/bin/env node
// Creates a teacher login and links it to a class (creating the class if new).
//   node scripts/add-teacher.mjs <username> <class>
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or from
// .env.local (written by scripts/local.sh). Works the same against the cloud
// project later. The password is typed in, hidden, and never stored.
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { stdin, stdout, argv, exit, env } from 'node:process'

const require = createRequire(new URL('../web/package.json', import.meta.url))
const { createClient } = require('@supabase/supabase-js')

const [username, className] = argv.slice(2)
if (!username || !className) {
  console.error('שימוש: node scripts/add-teacher.mjs <שם-משתמש> <כיתה>   (למשל: node scripts/add-teacher.mjs dana יא2)')
  exit(1)
}

const envFile = new URL('../.env.local', import.meta.url)
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/)
    if (m && !env[m[1]]) env[m[1]] = m[2]
  }
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('חסרים SUPABASE_URL ו-SUPABASE_SERVICE_ROLE_KEY (הריצו קודם scripts/local.sh)')
  exit(1)
}

/**
 * Same rule as toLoginEmail on the login screen (keep them in step): English
 * letters become <name>@ramzor.local; any other name (e.g. Hebrew) becomes
 * u.<UTF-8 bytes in hex>@ramzor.local, since Supabase refuses other letters.
 */
function toLoginEmail(name) {
  const u = name.trim().normalize('NFC').toLowerCase()
  if (u.includes('@')) return u
  if (/^[a-z0-9._-]+$/.test(u)) return `${u}@ramzor.local`
  return `u.${Buffer.from(u, 'utf8').toString('hex')}@ramzor.local`
}
const email = toLoginEmail(username)
if (email.split('@')[0].length > 64) {
  console.error('שם המשתמש ארוך מדי. בחרו שם קצר יותר.')
  exit(1)
}

function askHidden(prompt) {
  return new Promise((resolve) => {
    stdout.write(prompt)
    let value = ''
    stdin.setRawMode?.(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode?.(false)
        stdin.pause()
        stdin.off('data', onData)
        stdout.write('\n')
        resolve(value)
      } else if (ch === '\u0003') {
        exit(130)
      } else if (ch === '\u007f' || ch === '\b') {
        value = value.slice(0, -1)
      } else {
        value += ch
      }
    }
    stdin.on('data', onData)
  })
}

const password = await askHidden(`סיסמה ל-${username} (לפחות 8 תווים): `)
if (password.length < 8) {
  console.error('הסיסמה קצרה מדי')
  exit(1)
}
if ((await askHidden('שוב, לאימות: ')) !== password) {
  console.error('הסיסמאות לא תואמות')
  exit(1)
}

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
if (created.error) {
  console.error(`לא נוצר משתמש: ${created.error.message}`)
  exit(1)
}
const userId = created.data.user.id

let { data: cls, error } = await admin.from('classes').select('id').eq('name', className).maybeSingle()
if (error) throw error
if (!cls) {
  ;({ data: cls, error } = await admin.from('classes').insert({ name: className }).select('id').single())
  if (error) throw error
  const settings = await admin.from('class_settings').insert({ class_id: cls.id })
  if (settings.error) throw settings.error
}
const link = await admin.from('class_teachers').insert({ class_id: cls.id, user_id: userId })
if (link.error) throw link.error

console.log(`נוצר: ${username} → כיתה ${className}. אפשר להתחבר עם שם המשתמש "${username}".`)
