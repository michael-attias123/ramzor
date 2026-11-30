// A small stand-in for the supabase-js client (after house-manager's
// demo/client.ts): just the query-builder, rpc and auth calls this app makes,
// over the in-memory tables, with the same row-level security as the SQL.
import { RPCS } from './rpc'
import { DEMO_TEACHER } from './seed'
import { currentUserId, db, isSignedIn, primaryKey, save, setSignedIn, withDefaults, type Row } from './store'

type Result = { data: unknown; error: { message: string } | null }

/** public.is_class_teacher() */
export function isClassTeacher(classId: unknown): boolean {
  return isSignedIn() && db.class_teachers.some((t) => t.class_id === classId && t.user_id === currentUserId())
}

// Every table: "using (is_class_teacher(class_id)) with check (...)".
const classOf = (table: string, row: Row) => (table === 'classes' ? row.id : row.class_id)
// The grants: teachers cannot write classes or class_teachers.
const READ_ONLY = ['classes', 'class_teachers']
// national_id has no use in the UI; the demo refuses to hand it out, as a reminder.
const HIDDEN_COLUMNS: Record<string, string[]> = { students: ['national_id'] }

function pick(row: Row, columns: string[] | '*'): Row {
  if (columns === '*') return { ...row }
  return Object.fromEntries(columns.map((c) => [c, row[c]]))
}

class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select'
  private columns: string[] | '*' | null = null
  private filters: ((row: Row) => boolean)[] = []
  private orders: { column: string; ascending: boolean }[] = []
  private max: number | null = null
  private skip = 0
  private one: 'single' | 'maybe' | null = null
  private payload: Row | Row[] | null = null

  constructor(private table: string) {}

  select(columns = '*') {
    this.columns = columns.trim() === '*' ? '*' : columns.split(',').map((c) => c.trim())
    return this
  }
  insert(values: Row | Row[]) {
    this.op = 'insert'
    this.payload = values
    return this
  }
  upsert(values: Row | Row[]) {
    this.op = 'upsert'
    this.payload = values
    return this
  }
  update(values: Row) {
    this.op = 'update'
    this.payload = values
    return this
  }
  delete() {
    this.op = 'delete'
    return this
  }
  eq(column: string, value: unknown) {
    this.filters.push((r) => r[column] === value)
    return this
  }
  in(column: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[column]))
    return this
  }
  order(column: string, options: { ascending?: boolean } = {}) {
    this.orders.push({ column, ascending: options.ascending ?? true })
    return this
  }
  limit(count: number) {
    this.max = count
    return this
  }
  range(from: number, to: number) {
    this.skip = from
    this.max = to - from + 1
    return this
  }
  single() {
    this.one = 'single'
    return this
  }
  maybeSingle() {
    this.one = 'maybe'
    return this
  }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    let result: Result
    try {
      result = { data: this.run(), error: null }
    } catch (err) {
      result = { data: null, error: { message: err instanceof Error ? err.message : String(err) } }
    }
    return Promise.resolve(result).then(onfulfilled, onrejected)
  }

  private run(): unknown {
    const rows = db[this.table]
    if (!rows) throw new Error(`Could not find the table 'public.${this.table}'`)
    const visible = (r: Row) => isClassTeacher(classOf(this.table, r))
    const matches = (r: Row) => visible(r) && this.filters.every((f) => f(r))
    const check = (r: Row) => {
      if (!isClassTeacher(classOf(this.table, r))) {
        throw new Error(`new row violates row-level security policy for table "${this.table}"`)
      }
    }
    if (this.op !== 'select' && READ_ONLY.includes(this.table)) throw new Error(`permission denied for table ${this.table}`)
    const hidden = HIDDEN_COLUMNS[this.table] ?? []
    if (this.columns && (this.columns === '*' ? hidden.length : this.columns.some((c) => hidden.includes(c)))) {
      throw new Error(`demo: ${this.table}.${hidden.join(', ')} is never selected by the app`)
    }

    let affected: Row[]
    switch (this.op) {
      case 'select':
        affected = rows.filter(matches)
        break
      case 'insert':
        affected = [this.payload ?? []].flat().map((v) => withDefaults(this.table, v))
        affected.forEach(check)
        rows.push(...affected)
        break
      case 'upsert': {
        const key = primaryKey(this.table)
        affected = []
        for (const value of [this.payload ?? []].flat()) {
          check(value)
          const existing = rows.find((r) => key.every((k) => r[k] === value[k]))
          if (existing) Object.assign(existing, value)
          else rows.push(withDefaults(this.table, value))
        }
        break
      }
      case 'update':
        affected = rows.filter(matches)
        for (const row of affected) Object.assign(row, this.payload)
        break
      case 'delete': {
        affected = rows.filter(matches)
        const gone = new Set(affected)
        db[this.table] = rows.filter((r) => !gone.has(r))
        cascadeDelete(this.table, affected)
        break
      }
    }
    if (this.op !== 'select') save()
    if (this.op !== 'select' && !this.columns) return null

    let out = [...affected]
    for (const { column, ascending } of [...this.orders].reverse()) {
      out.sort((a, b) => {
        const x = a[column]
        const y = b[column]
        if (x === y) return 0
        return (String(x).localeCompare(String(y), 'he')) * (ascending ? 1 : -1)
      })
    }
    out = out.slice(this.skip)
    if (this.max !== null) out = out.slice(0, this.max)
    const shaped = out.map((r) => structuredClone(pick(r, this.columns ?? '*')))
    if (this.one) {
      if (shaped.length > 1 || (this.one === 'single' && shaped.length === 0)) {
        throw new Error('JSON object requested, multiple (or no) rows returned')
      }
      return shaped[0] ?? null
    }
    return shaped
  }
}

// The ON DELETE CASCADE rules: a week takes its roster and marks with it.
function cascadeDelete(table: string, rows: Row[]) {
  if (table !== 'weeks') return
  const ids = new Set(rows.map((r) => r.id))
  db.week_students = db.week_students.filter((r) => !ids.has(r.week_id))
  db.marks = db.marks.filter((r) => !ids.has(r.week_id))
  db.day_colors = db.day_colors.filter((r) => !ids.has(r.week_id))
}

function session() {
  return {
    access_token: 'demo',
    token_type: 'bearer',
    user: { id: DEMO_TEACHER, email: 'demo@ramzor.local', user_metadata: {}, app_metadata: {}, aud: 'authenticated' },
  }
}

type AuthListener = (event: string, current: ReturnType<typeof session> | null) => void
const listeners = new Set<AuthListener>()
const emit = (event: string) => {
  for (const l of listeners) l(event, isSignedIn() ? session() : null)
}

const auth = {
  onAuthStateChange(callback: AuthListener) {
    listeners.add(callback)
    setTimeout(() => callback('INITIAL_SESSION', isSignedIn() ? session() : null), 0)
    return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }
  },
  /** Any username and password sign in as the demo teacher. */
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    if (!email || !password) return { data: { session: null }, error: { message: 'Invalid login credentials' } }
    setSignedIn(true)
    emit('SIGNED_IN')
    return { data: { session: session() }, error: null }
  },
  async updateUser() {
    return { data: { user: session().user }, error: null }
  },
  async signOut() {
    setSignedIn(false)
    emit('SIGNED_OUT')
    return { error: null }
  },
}

export const demoClient = {
  from: (table: string) => new Query(table),
  /** Like supabase-js: awaitable, with .range() for a set-returning function. */
  rpc(name: string, args: Record<string, unknown> = {}) {
    const call = (): Result => {
      const fn = RPCS[name]
      if (!fn) return { data: null, error: { message: `function ${name} does not exist` } }
      try {
        const data = structuredClone(fn(args))
        save()
        return { data, error: null }
      } catch (err) {
        return { data: null, error: { message: err instanceof Error ? err.message : String(err) } }
      }
    }
    let window: [number, number] | null = null
    const builder = {
      range(from: number, to: number) {
        window = [from, to]
        return builder
      },
      then<A = Result, B = never>(
        onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
        onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
      ): PromiseLike<A | B> {
        const result = call()
        if (window && Array.isArray(result.data)) result.data = result.data.slice(window[0], window[1] + 1)
        return Promise.resolve(result).then(onfulfilled, onrejected)
      },
    }
    return builder
  },
  auth,
}
