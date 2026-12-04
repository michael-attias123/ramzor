import { db, setSignedIn } from './store'
import { addClassTeacher, adminListUsers, adminSetRole, applyImport, deleteDay, importWeek, isAdmin, matchStudents, myAccess, setDayColor, setMark, undoBatch } from './rpc'
import { demoClient } from './client'
import { DEMO_CLASS, createEmptyClass } from './seed'

const args = (over: Record<string, unknown> = {}) => ({
  p_class_id: DEMO_CLASS,
  p_starts_on: '2026-11-29',
  p_ends_on: '2026-12-05',
  p_colors: ['green', 'red'],
  p_students: [{ national_id: '204518732', full_name: 'בן דוד יואב' }],
  p_marks: [
    { national_id: '204518732', color: 'red', day: '2026-11-29', lesson: 2 },
    { national_id: '204518732', color: 'green', day: null, lesson: 1 },
  ],
  ...over,
})

describe('demo import_week', () => {
  beforeEach(() => setSignedIn(true))

  it('refuses a caller who is not signed in as the teacher', () => {
    setSignedIn(false)
    expect(() => importWeek(args())).toThrow('not a teacher')
  })

  it('imports, then replaces only the uploaded colors on the days the upload covers', () => {
    const weekId = importWeek(args())
    const mine = () => db.marks.filter((m) => m.week_id === weekId)
    expect(mine()).toHaveLength(2)
    // Another day: Sunday's red stays (uploads come in every evening).
    importWeek(args({ p_colors: ['red'], p_marks: [{ national_id: '204518732', color: 'red', day: '2026-12-01', lesson: 4 }] }))
    expect(mine().map((m) => `${m.color}:${m.lesson}`).sort()).toEqual(['green:1', 'red:2', 'red:4'])
    // Sunday again: Sunday's red is replaced.
    importWeek(args({ p_colors: ['red'], p_marks: [{ national_id: '204518732', color: 'red', day: '2026-11-29', lesson: 6 }] }))
    expect(mine().map((m) => `${m.color}:${m.day}:${m.lesson}`).sort()).toEqual(['green:null:1', 'red:2026-11-29:6', 'red:2026-12-01:4'])
    // A picked day with no marks is cleared.
    importWeek(args({ p_colors: ['red'], p_marks: [], p_days: ['2026-12-01'] }))
    expect(mine().map((m) => `${m.color}:${m.day}:${m.lesson}`).sort()).toEqual(['green:null:1', 'red:2026-11-29:6'])
    expect(db.weeks.filter((w) => w.starts_on === '2026-11-29')).toHaveLength(1)
  })

  it('matches students without an ID by name, and gives them the ID when a file has it', () => {
    const named = { national_id: null, full_name: 'שם בלי זהות' }
    const weekId = importWeek(args({
      p_colors: ['green'],
      p_students: [named],
      p_marks: [{ national_id: null, full_name: 'שם בלי זהות', color: 'green', day: '2026-11-30', lesson: 1 }],
    }))
    importWeek(args({
      p_colors: ['green'],
      p_students: [named],
      p_marks: [{ national_id: null, full_name: 'שם בלי זהות', color: 'green', day: '2026-12-01', lesson: 1 }],
    }))
    const rows = () => db.students.filter((s) => s.full_name === 'שם בלי זהות')
    expect(rows()).toHaveLength(1)
    importWeek(args({
      p_colors: ['red'],
      p_students: [{ national_id: '999999998', full_name: 'שם בלי זהות' }],
      p_marks: [{ national_id: '999999998', color: 'red', day: '2026-12-02', lesson: 3 }],
    }))
    expect(rows()).toHaveLength(1)
    expect(rows()[0].national_id).toBe('999999998')
    expect(db.marks.filter((m) => m.week_id === weekId && m.student_id === rows()[0].id)).toHaveLength(3)
  })

  it('validates the week and the marks like the SQL', () => {
    expect(() => importWeek(args({ p_ends_on: '2026-12-06' }))).toThrow('seven days')
    expect(() => importWeek(args({ p_marks: [{ national_id: '204518732', color: 'red', day: '2026-12-07', lesson: 1 }] }))).toThrow()
    expect(() => importWeek(args({ p_marks: [{ national_id: '204518732', color: 'yellow', day: null, lesson: 1 }] }))).toThrow()
    expect(() => importWeek(args({ p_marks: [{ national_id: '204518732', color: 'green', day: null, lesson: 13 }] }))).toThrow()
    expect(() => importWeek(args({ p_marks: [{ national_id: '204518732', color: 'red', day: null, lesson: 1 }] }))).toThrow()
    expect(() => importWeek(args({ p_marks: [{ national_id: '204518732', color: 'green', day: '2026-12-06', lesson: 1 }] }))).toThrow()
  })

  it('imports into an empty class started from scratch', () => {
    const before = structuredClone(db)
    const replace = (next: typeof db) => {
      for (const key of Object.keys(db)) delete db[key]
      Object.assign(db, next)
    }
    const fresh = createEmptyClass('יא2')
    replace(fresh)
    try {
      const classId = fresh.classes[0].id
      const weekId = importWeek(args({ p_class_id: classId }))
      expect(db.weeks).toEqual([expect.objectContaining({ id: weekId, class_id: classId, starts_on: '2026-11-29' })])
      expect(db.students.map((s) => s.full_name)).toEqual(['בן דוד יואב'])
      expect(db.marks).toHaveLength(2)
      // The sample class is gone, so its id is refused.
      expect(() => importWeek(args({ p_class_id: DEMO_CLASS }))).toThrow('not a teacher')
    } finally {
      replace(before)
    }
  })

  it('accepts green and yellow with or without a day', () => {
    const weekId = importWeek(
      args({
        p_colors: ['green'],
        p_marks: [
          { national_id: '204518732', color: 'green', day: '2026-11-30', lesson: 3 },
          { national_id: '204518732', color: 'green', day: null, lesson: 4 },
        ],
      }),
    )
    const yoav = db.students.find((s) => s.national_id === '204518732' && s.class_id === DEMO_CLASS)!
    const green = db.marks.filter((m) => m.week_id === weekId && m.color === 'green' && m.student_id === yoav.id)
    expect(green.map((m) => `${m.day}:${m.lesson}`).sort()).toEqual(['2026-11-30:3', 'null:4'])
  })
})

describe('demo set_mark', () => {
  beforeEach(() => setSignedIn(true))
  const before = structuredClone(db)
  afterEach(() => {
    for (const key of Object.keys(db)) delete db[key]
    Object.assign(db, structuredClone(before))
  })

  const weekId = () => importWeek(args())
  const yoav = () => db.students.find((s) => s.class_id === DEMO_CLASS && s.national_id === '204518732')!.id as string
  const mark = (over: Record<string, unknown>) =>
    setMark({ p_class_id: DEMO_CLASS, p_student_id: yoav(), p_day: '2026-11-29', p_lesson: 2, p_color: 'yellow', ...over })
  const slot = (id: string, day: string, lesson: number) =>
    db.marks.filter((m) => m.week_id === id && m.student_id === yoav() && m.day === day && m.lesson === lesson)

  it('gives a lesson one color, and clears it', () => {
    const id = weekId()
    mark({})
    expect(slot(id, '2026-11-29', 2).map((m) => `${m.color}:${m.source}`)).toEqual(['yellow:app'])
    mark({ p_color: null })
    expect(slot(id, '2026-11-29', 2)).toEqual([])
  })

  it('keeps the app mark when the week is uploaded again', () => {
    const id = weekId()
    mark({})
    importWeek(args())
    expect(slot(id, '2026-11-29', 2).map((m) => m.color)).toEqual(['yellow'])
  })

  it('creates a week that was never uploaded, with the last roster', () => {
    const id = weekId()
    mark({ p_day: '2026-12-09', p_lesson: 1, p_color: 'red' })
    const week = db.weeks.find((w) => w.class_id === DEMO_CLASS && w.starts_on === '2026-12-06')!
    expect(week.ends_on).toBe('2026-12-12')
    const roster = (w: string) => db.week_students.filter((r) => r.week_id === w).map((r) => r.student_id).sort()
    expect(roster(week.id)).toEqual(roster(id))
    mark({ p_day: '2026-12-16', p_color: null })
    expect(db.weeks.some((w) => w.class_id === DEMO_CLASS && w.starts_on === '2026-12-13')).toBe(false)
  })

  it('keeps a day color by hand, replaces it, and clears it', () => {
    weekId()
    const color = (c: string | null, day = '2026-11-30') => setDayColor({ p_class_id: DEMO_CLASS, p_student_id: yoav(), p_day: day, p_color: c })
    const mine = () => db.day_colors.filter((r) => r.student_id === yoav()).map((r) => `${r.day}:${r.color}`)
    color('yellow')
    color('red')
    expect(mine()).toEqual(['2026-11-30:red'])
    color(null)
    expect(mine()).toEqual([])
    expect(() => color('purple')).toThrow('unknown color')
    // In a week never uploaded it creates the week; deleting the week takes the color with it.
    color('green', '2026-12-22')
    expect(db.weeks.some((w) => w.class_id === DEMO_CLASS && w.starts_on === '2026-12-20')).toBe(true)
  })

  it('validates like the SQL', () => {
    weekId()
    expect(() => mark({ p_lesson: 13 })).toThrow()
    expect(() => mark({ p_color: 'purple' })).toThrow('unknown color')
    expect(() => mark({ p_student_id: 'nobody' })).toThrow('unknown student')
    setSignedIn(false)
    expect(() => mark({})).toThrow('not a teacher')
  })
})

describe('demo managers', () => {
  beforeEach(() => setSignedIn(true))

  it('the demo user is a manager and sees every user with their classes', () => {
    expect(isAdmin()).toBe(true)
    const users = adminListUsers()
    expect(users.map((u) => u.username)).toEqual(expect.arrayContaining(['מורה', 'דנה']))
    expect(users.every((u) => u.classes.some((c) => c.id === DEMO_CLASS))).toBe(true)
  })

  it('creates a user through the function, gives a new class by name, and refuses the same name twice', async () => {
    const invoke = (body: Record<string, unknown>) => demoClient.functions.invoke('admin-users', { body })
    expect((await invoke({ action: 'create', username: 'רון', password: 'Aa123456', className: 'ט3' })).error).toBeNull()
    const ron = adminListUsers().find((u) => u.username === 'רון')!
    expect(ron.classes.map((c) => c.name)).toEqual(['ט3'])
    expect(db.class_settings.some((s) => s.class_id === ron.classes[0].id)).toBe(true)

    const again = await invoke({ action: 'create', username: 'רון', password: 'Aa123456', className: 'ט3' })
    expect(await (again.error as unknown as { context: Response }).context.json()).toEqual({ error: 'כבר יש משתמש בשם הזה.' })
    const short = await invoke({ action: 'create', username: 'גל', password: '123', className: 'ט3' })
    expect(short.error).not.toBeNull()

    // The same class name links to the same class.
    expect(addClassTeacher(ron.user_id, ' ' + DEMO_CLASS_NAME() + ' ')).toBe(DEMO_CLASS)
    expect((await invoke({ action: 'delete', userId: ron.user_id })).error).toBeNull()
    expect(db.class_teachers.some((t) => t.user_id === ron.user_id)).toBe(false)
  })
})

const DEMO_CLASS_NAME = () => db.classes.find((c) => c.id === DEMO_CLASS)!.name

describe('demo apply_import, delete_day and undo_batch', () => {
  beforeEach(() => setSignedIn(true))
  const NOA = { national_id: '918273645', full_name: 'דמו נועה' }
  const base = (over: Record<string, unknown> = {}) => ({
    p_class_id: DEMO_CLASS,
    p_students: [NOA],
    p_weeks: ['2027-03-07'],
    p_add: [] as Record<string, unknown>[],
    ...over,
  })
  const mine = () => db.marks.filter((m) => m.day >= '2027-03-07' && m.day <= '2027-03-13')

  it('adds, replaces and removes only what is listed, and refuses stale expectations', () => {
    applyImport(base({
      p_add: [
        { national_id: NOA.national_id, color: 'absent', day: '2027-03-08', lesson: 1 },
        { national_id: NOA.national_id, color: 'yellow', day: '2027-03-08', lesson: 1, note: 'איחור' },
        { national_id: NOA.national_id, color: 'green', day: '2027-03-08', lesson: 2 },
      ],
    }))
    expect(mine()).toHaveLength(3)
    const green = mine().find((m) => m.color === 'green')!
    const before = structuredClone(db.marks)
    expect(() => applyImport(base({ p_remove: [{ id: green.id, expect: 'red' }] }))).toThrow(expect.objectContaining({ code: '40001' }))
    expect(db.marks).toEqual(before)
    // A taken lesson: 40001.
    expect(() => applyImport(base({ p_add: [{ national_id: NOA.national_id, color: 'red', day: '2027-03-08', lesson: 2 }] }))).toThrow(
      expect.objectContaining({ code: '40001' }),
    )
    applyImport(base({ p_replace: [{ id: green.id, expect: 'green', color: 'red' }] }))
    expect(mine().map((m) => m.color).sort()).toEqual(['absent', 'red', 'yellow'])
  })

  it('deletes a day and undoes it exactly; only the latest batch can be undone', () => {
    applyImport(base({ p_add: [{ national_id: NOA.national_id, color: 'red', day: '2027-03-09', lesson: 3 }] }))
    const first = db.mark_batches.at(-1)!.id
    const before = structuredClone(db.marks.filter((m) => m.day === '2027-03-09'))
    const res = deleteDay({ p_class_id: DEMO_CLASS, p_day: '2027-03-09' })
    expect(res).toMatchObject({ marks: 1, students: 1, red: 1 })
    expect(db.marks.filter((m) => m.day === '2027-03-09')).toEqual([])
    expect(() => undoBatch({ p_batch_id: first })).toThrow(expect.objectContaining({ code: '40001' }))
    undoBatch({ p_batch_id: res.batch_id })
    expect(db.marks.filter((m) => m.day === '2027-03-09')).toEqual(before)
  })

  it('matches students without handing out IDs', () => {
    const rows = matchStudents({ p_class_id: DEMO_CLASS, p_students: [NOA, { national_id: null, full_name: 'אין כזה' }] })
    expect(rows).toEqual([{ idx: 0, student_id: expect.any(String), full_name: NOA.full_name }])
    expect(JSON.stringify(rows)).not.toContain(NOA.national_id)
  })

  it('refuses another class', () => {
    setSignedIn(false)
    expect(() => applyImport(base())).toThrow(expect.objectContaining({ code: '42501' }))
    expect(() => deleteDay({ p_class_id: DEMO_CLASS, p_day: '2027-03-09' })).toThrow(expect.objectContaining({ code: '42501' }))
  })
})

describe('demo school roles', () => {
  beforeEach(() => setSignedIn(true))

  it('a school role reads every class, read only, and the manager sets it', async () => {
    Object.assign(db, createEmptyClass('ח1'))
    db.app_admins = [{ user_id: db.class_teachers[0].user_id }]
    db.users = [{ id: db.class_teachers[0].user_id, username: 'מנהל', last_sign_in_at: null }]
    const me = db.class_teachers[0].user_id
    // Another class this user doesn't teach.
    db.users.push({ id: 'other', username: 'אחר', last_sign_in_at: null })
    const other = addClassTeacher('other', 'ח2')
    const before = await demoClient.from('classes').select('id')
    expect((before.data as { id: string }[]).map((c) => c.id)).not.toContain(other)

    adminSetRole({ p_user_id: me, p_role: 'principal' })
    expect(myAccess()).toMatchObject({ role: 'principal', is_admin: true, teaches: [db.classes[0].id] })
    const after = await demoClient.from('classes').select('id')
    expect((after.data as { id: string }[]).map((c) => c.id)).toContain(other)
    // Read only: writes to the other class are refused.
    const write = await demoClient.from('class_settings').upsert({ class_id: other, red_min_red: 9 })
    expect(write.error).not.toBeNull()
    expect(() => setMark({ p_class_id: other, p_student_id: 'x', p_day: '2026-12-01', p_lesson: 1, p_color: 'red' })).toThrow('not a teacher')

    expect(() => adminSetRole({ p_user_id: me, p_role: 'janitor' })).toThrow('unknown role')
    adminSetRole({ p_user_id: me, p_role: null })
    expect(myAccess().role).toBeNull()
  })
})
