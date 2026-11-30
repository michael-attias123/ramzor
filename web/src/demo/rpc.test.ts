import { db, setSignedIn } from './store'
import { importWeek } from './rpc'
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

  it('imports, then replaces only the uploaded colors', () => {
    const weekId = importWeek(args())
    const mine = () => db.marks.filter((m) => m.week_id === weekId)
    expect(mine()).toHaveLength(2)
    importWeek(args({ p_colors: ['red'], p_marks: [{ national_id: '204518732', color: 'red', day: '2026-12-01', lesson: 4 }] }))
    expect(mine().map((m) => `${m.color}:${m.lesson}`).sort()).toEqual(['green:1', 'red:4'])
    expect(db.weeks.filter((w) => w.starts_on === '2026-11-29')).toHaveLength(1)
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
    const green = db.marks.filter((m) => m.week_id === weekId && m.color === 'green')
    expect(green.map((m) => `${m.day}:${m.lesson}`).sort()).toEqual(['2026-11-30:3', 'null:4'])
  })
})
