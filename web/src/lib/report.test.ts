import { dayColorsOf } from './dayColor'
import { buildDayReport } from './report'
import { DEFAULT_DAY_RULE } from './status'

const marks = [
  { student_id: 'a', color: 'red' as const, day: '2026-11-30', lesson: 2 },
  { student_id: 'a', color: 'red' as const, day: '2026-11-30', lesson: 5 },
  { student_id: 'b', color: 'yellow' as const, day: '2026-11-30', lesson: 8 },
  { student_id: 'b', color: 'green' as const, day: '2026-12-01', lesson: 1 },
  { student_id: 'c', color: 'green' as const, day: null, lesson: 3 },
]

describe('dayColorsOf', () => {
  it('applies the daily rule, prefers the teacher, and leaves unmarked days empty', () => {
    const manual = new Map([['c|2026-11-30', 'yellow' as const]])
    const of = dayColorsOf(marks, DEFAULT_DAY_RULE, manual)
    expect(of('a', '2026-11-30')).toEqual({ color: 'red', manual: false })
    expect(of('b', '2026-11-30')).toEqual({ color: 'yellow', manual: false })
    expect(of('c', '2026-11-30')).toEqual({ color: 'yellow', manual: true })
    expect(of('a', '2026-12-01')).toEqual({ color: 'green', manual: false })
    expect(of('a', '2026-12-02')).toBeNull()
  })

  it('goes back to automatic while a clear is being saved', () => {
    const of = dayColorsOf(marks, DEFAULT_DAY_RULE, new Map([['a|2026-11-30', null]]))
    expect(of('a', '2026-11-30')).toEqual({ color: 'red', manual: false })
  })
})

describe('buildDayReport', () => {
  it('lists lessons 1 to 8, each student by name, and totals per color', () => {
    const report = buildDayReport({
      className: 'ח1',
      day: '2026-11-30',
      students: [{ id: 'b', name: 'לוי' }, { id: 'a', name: 'כהן' }, { id: 'c', name: 'אבי' }],
      marks,
      colorOf: dayColorsOf(marks, DEFAULT_DAY_RULE, new Map()),
    })
    expect(report.lessons).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(report.rows.map((r) => r.name)).toEqual(['אבי', 'כהן', 'לוי'])
    expect(report.rows[1].marks).toEqual([null, 'red', null, null, 'red', null, null, null])
    expect(report.rows[2].marks[7]).toBe('yellow')
    expect(report.totals.find((t) => t.color === 'red')).toMatchObject({ marks: 2, students: 1 })
    expect(report.totals.find((t) => t.color === 'green')).toMatchObject({ marks: 0, students: 1 })
  })

  it('adds lesson 0 only when someone was marked in it', () => {
    const early = [...marks, { student_id: 'a', color: 'yellow' as const, day: '2026-11-30', lesson: 0 }]
    const report = buildDayReport({ className: 'ח1', day: '2026-11-30', students: [], marks: early, colorOf: () => null })
    expect(report.lessons[0]).toBe(0)
  })
})
