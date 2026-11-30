#!/usr/bin/env node
// Creates a teacher login and gives it a class (creating the class if new).
//   node scripts/add-teacher.mjs <username> <class>
// For the first user; after that a manager adds users from the app's
// "משתמשים" screen (make the first one a manager with scripts/make-admin.mjs).
// The password is typed in, hidden, and never stored.
import { stdin, stdout, argv, exit } from 'node:process'
import { MIN_PASSWORD, toLoginEmail, usernameProblem } from '../supabase/functions/_shared/login.mjs'
import { adminClient, explain } from './supabase-admin.mjs'

const [rawName, className] = argv.slice(2)
if (!rawName || !className) {
  console.error('שימוש: node scripts/add-teacher.mjs <שם-משתמש> <כיתה>   (למשל: node scripts/add-teacher.mjs dana יא2)')
  exit(1)
}
const username = rawName.trim().normalize('NFC')
const problem = usernameProblem(username)
if (problem) {
  console.error(problem)
  exit(1)
}
const email = toLoginEmail(username)
const admin = adminClient()

// Reads one line without echoing it. Goes through the input a character at a
// time, so a pasted password, Windows' \r\n and a piped stdin all work; what
// follows the line is kept for the next question.
let leftover = ''
function askHidden(prompt) {
  return new Promise((resolve) => {
    stdout.write(prompt)
    let value = ''
    const tty = Boolean(stdin.isTTY)
    const finish = (rest) => {
      stdin.off('data', feed)
      stdin.off('end', onEnd)
      if (tty) stdin.setRawMode(false)
      stdin.pause()
      leftover = rest
      stdout.write('\n')
      resolve(value)
    }
    const onEnd = () => finish('')
    function feed(chunk) {
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i]
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          let rest = chunk.slice(i + 1)
          if (ch === '\r' && rest[0] === '\n') rest = rest.slice(1)
          finish(rest)
          return
        }
        if (ch === '\u0003') exit(130)
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1)
        else value += ch
      }
    }
    if (tty) stdin.setRawMode(true)
    stdin.setEncoding('utf8')
    stdin.on('data', feed)
    stdin.on('end', onEnd)
    stdin.resume()
    if (leftover) {
      const rest = leftover
      leftover = ''
      feed(rest)
    }
  })
}

const password = await askHidden(`סיסמה ל-${username} (לפחות ${MIN_PASSWORD} תווים): `)
if (password.length < MIN_PASSWORD) {
  console.error('הסיסמה קצרה מדי')
  exit(1)
}
if ((await askHidden('שוב, לאימות: ')) !== password) {
  console.error('הסיסמאות לא תואמות')
  exit(1)
}

const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username } })
if (created.error) {
  console.error(`לא נוצר משתמש: ${explain(created.error)}`)
  exit(1)
}
const granted = await admin.rpc('add_class_teacher', { p_user_id: created.data.user.id, p_class_name: className })
if (granted.error) {
  await admin.auth.admin.deleteUser(created.data.user.id)
  console.error(`המשתמש לא נוצר, כי לא הצלחנו לשייך אותו לכיתה: ${explain(granted.error)}`)
  exit(1)
}

console.log(`נוצר: ${username} → כיתה ${className.trim()}. אפשר להתחבר עם שם המשתמש "${username}".`)
