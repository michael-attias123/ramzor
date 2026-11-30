// The username a person types at sign-in, and the login address behind it.
// Shared by the admin-users Edge Function and scripts/*.mjs; the login screen
// has the same toLoginEmail (web/src/features/auth/LoginPage.tsx), and a test
// there checks the two agree.

/**
 * English names become <name>@ramzor.local; any other name (e.g. Hebrew)
 * becomes u.<UTF-8 bytes in hex>@ramzor.local, since Supabase Auth refuses
 * other letters in an address.
 * @param {string} username
 * @returns {string}
 */
export function toLoginEmail(username) {
  const u = username.trim().normalize('NFC').toLowerCase()
  if (u.includes('@')) return u
  if (/^[a-z0-9._-]+$/.test(u)) return `${u}@ramzor.local`
  const hex = [...new TextEncoder().encode(u)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `u.${hex}@ramzor.local`
}

/**
 * Why a new username can't be used, as one sentence for the person typing
 * it; null when it can.
 * @param {string} username
 * @returns {string | null}
 */
export function usernameProblem(username) {
  const u = username.trim().normalize('NFC')
  if (!u) return 'צריך לכתוב שם משתמש.'
  if (/\s/.test(u)) return 'שם משתמש לא יכול לכלול רווחים.'
  if (!/^[א-תa-zA-Z0-9._-]+$/.test(u)) {
    return 'שם משתמש יכול לכלול רק אותיות בעברית או באנגלית, ספרות, נקודה, מקף וקו תחתון.'
  }
  // u.<hex> is how Hebrew names are stored; an English name like it would clash.
  if (/^u\./i.test(u)) return 'שם משתמש לא יכול להתחיל ב-u.'
  if (toLoginEmail(u).split('@')[0].length > 64) return 'שם המשתמש ארוך מדי. בחרו שם קצר יותר.'
  return null
}

/** Supabase Auth's own minimum is 8 as well (supabase/config.toml, the cloud project). */
export const MIN_PASSWORD = 8
