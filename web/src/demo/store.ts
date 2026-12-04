// In-memory tables for the demo build, saved to localStorage so changes
// survive a reload. Storage can be unavailable (private mode, previews), in
// which case the demo still works for the session.
import { createEmptyClass, createSeed, demoUsers, DEMO_CLASS, DEMO_TEACHER } from './seed'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>
export type Db = Record<string, Row[]>

// v3: the sample class has a mark in every lesson, so an empty one reads as an absence.
const DB_KEY = 'ramzor-demo-db-v3'
const SESSION_KEY = 'ramzor-demo-signed-in'

export function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Not persisted; fine for a demo.
  }
}

/** Tables and columns added since a copy was saved, as a migration would. */
function normalize(db: Db): Db {
  db.school_roles ??= []
  db.mark_batches ??= []
  db.mark_batch_rows ??= []
  // Marks have a numeric id (the upload review and undo name rows by it) and a source.
  let next = Math.max(0, ...db.marks.map((m) => (typeof m.id === 'number' ? m.id : 0))) + 1
  for (const m of db.marks) {
    if (typeof m.id !== 'number') m.id = next++
    m.source ??= 'file'
  }
  return db
}

/** The next id of a table with an identity column. */
export function nextId(table: string): number {
  return Math.max(0, ...(db[table] ?? []).map((r) => (typeof r.id === 'number' ? r.id : 0))) + 1
}

function load(): Db {
  return normalize(loadRaw())
}

function loadRaw(): Db {
  const saved = read(DB_KEY)
  if (saved) {
    try {
      const db = JSON.parse(saved) as Db
      // Saved before a table or a settings column existed: add them, as a migration would.
      db.day_colors ??= []
      db.lesson_plans ??= []
      db.other_group_lessons ??= []
      if (!db.users) Object.assign(db, demoUsers())
      for (const s of db.class_settings ?? []) {
        s.day_red_min_red ??= 2
        s.day_yellow_min_red ??= 1
        s.day_yellow_min_yellow ??= 1
      }
      return db
    } catch {
      // Fall through to a fresh seed.
    }
  }
  return createSeed()
}

export const db: Db = load()

export function save() {
  write(DB_KEY, JSON.stringify(db))
}

// ?demo-login in the URL opens the demo already signed in (for screenshots and
// the design detector, which cannot type into the login form).
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo-login')) write(SESSION_KEY, '1')
// ?theme=dark or ?theme=light pins the theme (index.css honours data-theme), for screenshots of both.
if (typeof location !== 'undefined') {
  const theme = new URLSearchParams(location.search).get('theme')
  if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme
}

export const isSignedIn = () => read(SESSION_KEY) === '1'
export const setSignedIn = (on: boolean) => write(SESSION_KEY, on ? '1' : null)

export function currentUserId(): string {
  return DEMO_TEACHER
}

/** Back to the invented sample class. */
export function resetDemo() {
  write(DB_KEY, null)
  window.location.hash = '#/'
  window.location.reload()
}

/**
 * Replaces the demo data with one empty class of this name, so a teacher can
 * try the app from the first upload, with their own files if they like. It
 * all stays in this browser's storage; nothing is sent anywhere.
 */
export function startEmptyClass(name: string) {
  write(DB_KEY, JSON.stringify(createEmptyClass(name.trim())))
  window.location.hash = '#/manage'
  window.location.reload()
}

/** True while the demo still shows the invented sample class. */
export const isSampleData = () => db.classes.some((c) => c.id === DEMO_CLASS)

export function uuid(): string {
  return crypto.randomUUID()
}

/** Columns that are part of each table's primary key (for upsert). */
export const PRIMARY_KEYS: Record<string, string[]> = {
  class_teachers: ['class_id', 'user_id'],
  app_admins: ['user_id'],
  week_students: ['week_id', 'student_id'],
  day_colors: ['student_id', 'day'],
  class_settings: ['class_id'],
  lesson_plans: ['class_id', 'weekday'],
  other_group_lessons: ['student_id', 'day', 'lesson'],
}

export function primaryKey(table: string): string[] {
  return PRIMARY_KEYS[table] ?? ['id']
}

export function withDefaults(table: string, row: Row): Row {
  const base: Row = {}
  if (!PRIMARY_KEYS[table]) base.id = uuid()
  base.created_at = new Date().toISOString()
  return { ...base, ...row }
}
