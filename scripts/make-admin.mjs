#!/usr/bin/env node
// Makes an existing user a manager, who can add users and give them classes
// from the app's "משתמשים" screen. Once there is one, managers can do the rest
// in the app; this is for the first.
//   node scripts/make-admin.mjs <username>          make a manager
//   node scripts/make-admin.mjs <username> --remove  no longer a manager
import { argv, exit } from 'node:process'
import { toLoginEmail } from '../supabase/functions/_shared/login.mjs'
import { adminClient, explain } from './supabase-admin.mjs'

const args = argv.slice(2)
const remove = args.includes('--remove')
const username = args.find((a) => !a.startsWith('--'))
if (!username) {
  console.error('שימוש: node scripts/make-admin.mjs <שם-משתמש> [--remove]')
  exit(1)
}

const admin = adminClient()
const email = toLoginEmail(username)

let user = null
for (let page = 1; !user; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
  if (error) {
    console.error(explain(error))
    exit(1)
  }
  user = data.users.find((u) => u.email === email) ?? null
  if (data.users.length < 1000) break
}
if (!user) {
  console.error(`אין משתמש בשם "${username}". צרו אותו קודם: node scripts/add-teacher.mjs ${username} <כיתה>`)
  exit(1)
}

const result = remove
  ? await admin.from('app_admins').delete().eq('user_id', user.id)
  : await admin.from('app_admins').upsert({ user_id: user.id })
if (result.error) {
  console.error(explain(result.error))
  exit(1)
}
console.log(remove
  ? `הרשאת הניהול של ${username} הוסרה.`
  : `ל-${username} יש עכשיו הרשאת ניהול. במסך "משתמשים" באפליקציה אפשר להוסיף משתמשים ולתת להם כיתות.`)
