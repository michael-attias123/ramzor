// @vitest-environment node
import readXlsxFile from 'read-excel-file/node'
import { NOT_A_RAMZOR_FILE, parseWorkbook } from './parseWorkbook'
import { combineFiles, withPickedDays } from './combine'
import { defaultPlan, lessonsIn, placePlan, planFromTimetable, planProblem, planWarnings, subjectTitle, timetableAfter, withSummaryDay } from './subjects'
import { absences } from '@/lib/absence'
import { todayISO } from '@/lib/dates'
import type { SubjectCounts } from './types'

const fixture = async (name: string) => {
  const sheets = await readXlsxFile(
    decodeURIComponent(new URL(`../../../fixtures/${name}.xlsx`, import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'),
  )
  return sheets[0].data as unknown[][]
}
// The fixtures' invented class, in order (scripts/make-fixtures.mjs).
const STUDENT_NAMES = ['אברהמי נועה', 'בן דוד יואב', 'גולן מאיה', 'דהן איתי', 'הלוי שירה', 'וקנין עומר', 'זילברמן תמר', 'חדד אורי', 'טל ליה', 'יוסף אדם', 'כהן רוני', 'לוי עידו', 'מזרחי הילה', 'נחום בר']
const summary = async () => Promise.all(['green', 'yellow', 'red'].map(async (c) => parseWorkbook(await fixture(`summary-${c}`))))

describe('the "ריכוז התנהגות" export', () => {
  it('reads color, class, subjects in order and counts, with no dates or IDs', async () => {
    const [green, yellow, red] = await summary()
    expect(green).toMatchObject({ className: 'ח1', color: 'green', dateless: true, suggestedDay: todayISO(), marks: [] })
    expect(yellow.color).toBe('yellow')
    expect(red.color).toBe('red')
    expect(green.students).toHaveLength(14)
    expect(green.students.every((s) => s.nationalId === null)).toBe(true)
    expect(green.subjects!.map((s) => subjectTitle(s.name))).toEqual(['אנגלית', 'ספורט', 'לשון', 'מתמטיקה'])
    // A color no one got in a subject leaves the column out, as the real export does.
    expect(red.subjects!.map((s) => subjectTitle(s.name))).toEqual(['אנגלית', 'לשון', 'מתמטיקה'])
    expect(green.subjects![0].counts['name:אברהמי נועה']).toEqual({ green: 2 })
  })

  it('refuses a cell of another color', () => {
    const rows = [
      ['ריכוז התנהגות לתלמיד- הקבוצה הירוקה'],
      [],
      ["מס'", 'שם התלמיד', 'שכבה', 'כיתה', 'אנגלית - מורה'],
      ['1', 'שם', 'יא', '2', 'אדום: 1'],
    ]
    expect(() => parseWorkbook(rows)).toThrow(NOT_A_RAMZOR_FILE)
  })

  it('reads the class from שכבה and כיתה', () => {
    const rows = [
      ['ריכוז התנהגות לתלמיד- קבוצה אדומה'],
      [],
      ["מס'", 'שם התלמיד', 'שכבה', 'כיתה', 'לשון - מורה'],
      ['1', 'שם  אחד', 'יא', '2', 'אדום: 2'],
    ]
    const f = parseWorkbook(rows)
    expect(f.className).toBe('יא2')
    expect(f.students[0].fullName).toBe('שם אחד')
  })
})

describe('placing subjects on lessons', () => {
  it('merges the color files and puts the subjects one after the other from lesson 1', async () => {
    const { week } = combineFiles(await summary(), 'ח1')
    const subjects = week.dateless!.subjects
    expect(subjects.map((s) => subjectTitle(s.name))).toEqual(['אנגלית', 'ספורט', 'לשון', 'מתמטיקה'])
    expect(subjects.map(lessonsIn)).toEqual([2, 1, 1, 2])
    expect(placePlan(defaultPlan(subjects)).map((p) => p.lessons)).toEqual([[1, 2], [3], [4], [5, 6]])
  })

  it('makes the marks for the picked day: green first, then yellow, then red; missing lessons stay empty', async () => {
    const { week } = combineFiles(await summary(), 'ח1')
    const done = withSummaryDay(week, '2026-12-02', defaultPlan(week.dateless!.subjects))
    expect(done).toMatchObject({ startsOn: '2026-11-29', endsOn: '2026-12-05', coverDays: ['2026-12-02'] })
    expect(done.dateless).toBeUndefined()
    const of = (name: string) => done.marks.filter((m) => m.fullName === name).map((m) => `${m.lesson}:${m.color}`).sort()
    // Student 1: English one green, one red; maths one yellow, one red.
    expect(of('בן דוד יואב')).toEqual(['1:green', '2:red', '3:green', '4:green', '5:yellow', '6:red'])
    // Student 4 missed one English lesson: lesson 2 has no mark (an absence).
    expect(of('הלוי שירה')).toEqual(['1:green', '3:green', '4:green', '5:green', '6:green'])
    // Student 13 missed the whole day.
    expect(of('נחום בר')).toEqual([])
    expect(done.marks.every((m) => m.day === '2026-12-02' && m.nationalId === null)).toBe(true)
  })

  it('follows the teacher\'s order, lesson counts and starts', async () => {
    const { week } = combineFiles(await summary(), 'ח1')
    const plan = defaultPlan(week.dateless!.subjects)
    // Maths first, then a free period, then the rest.
    const reordered = [{ ...plan[3], start: 1 }, { ...plan[0], start: 4 }, plan[1], plan[2]]
    expect(placePlan(reordered).map((p) => p.lessons)).toEqual([[1, 2], [4, 5], [6], [7]])
    expect(planProblem(reordered)).toBeNull()
  })

  it('says what is wrong with a plan', async () => {
    const { week } = combineFiles(await summary(), 'ח1')
    const subjects = week.dateless!.subjects
    const plan = defaultPlan(subjects)
    expect(planProblem([plan[0], { ...plan[1], start: 2 }, ...plan.slice(2)])).toMatch(/שניהם בשיעור 2/)
    expect(planProblem([{ ...plan[0], start: 12 }, ...plan.slice(1)])).toMatch(/עוברים את שיעור 12/)
    expect(planWarnings(plan, subjects)).toEqual([])
  })

  it('fewer lessons than marks, or none, deletes the extra marks (greens first)', async () => {
    const { week } = combineFiles(await summary(), 'ח1')
    const subjects = week.dateless!.subjects
    const plan = defaultPlan(subjects)
    const fewer = [{ ...plan[0], lessons: 1 }, ...plan.slice(1)]
    expect(planProblem(fewer)).toBeNull()
    expect(planWarnings(fewer, subjects)[0]).toMatch(/באנגלית.*יימחקו/)
    const done = withSummaryDay(week, '2026-12-02', fewer)
    const of = (name: string) => done.marks.filter((m) => m.fullName === name).map((m) => `${m.lesson}:${m.color}`).sort()
    // English is lesson 1 only: Yoav's red stays, his green goes; sport moves to lesson 2.
    expect(of('בן דוד יואב')).toEqual(['1:red', '2:green', '3:green', '4:yellow', '5:red'])
    const deleted = [plan[0], { ...plan[1], lessons: 0 }, ...plan.slice(2)]
    expect(planWarnings(deleted, subjects)[0]).toMatch(/ספורט לא יישמר/)
    expect(placePlan(deleted).map((p) => p.lessons)).toEqual([[1, 2], [], [3], [4, 5]])
  })

  it('a subject in parallel to another takes its lessons, and each student counts where they were marked', () => {
    const subjects: SubjectCounts[] = [
      { name: 'אנגלית - א', counts: { 'name:דנה': { green: 1 }, 'name:רון': { green: 1 } } },
      { name: 'לשון - ב', counts: { 'name:טל': { red: 1 } } },
      { name: 'מתמטיקה - ג', counts: { 'name:דנה': { green: 1 }, 'name:רון': { green: 1 }, 'name:טל': { green: 1 } } },
    ]
    const plan = [...defaultPlan(subjects)]
    plan[1] = { ...plan[1], parallelWith: plan[0].name }
    expect(placePlan(plan).map((p) => p.lessons)).toEqual([[1], [1], [2]])
    expect(planProblem(plan)).toBeNull()
    expect(planProblem(defaultPlan(subjects).map((p, i) => (i === 1 ? { ...p, start: 1 } : p)))).toMatch(/במקביל/)
    const week = {
      className: 'ח1', startsOn: '2026-11-29', endsOn: '2026-12-05', colors: ['green', 'red'] as ('green' | 'red')[],
      students: ['דנה', 'רון', 'טל'].map((n) => ({ nationalId: null, fullName: n })), marks: [], undated: [],
      dateless: { suggestedDay: '2026-12-01', subjects },
    }
    const done = withSummaryDay(week, '2026-12-01', plan)
    // Tal was in the other group of lesson 1: present (red), not absent.
    expect(done.marks.map((m) => `${m.fullName}:${m.lesson}:${m.color}`).sort()).toEqual([
      'דנה:1:green', 'דנה:2:green', 'טל:1:red', 'טל:2:green', 'רון:1:green', 'רון:2:green',
    ])
  })

  it('refuses a weekly file and a ריכוז file together', async () => {
    const [green] = await summary()
    const weekly = parseWorkbook(await fixture('red'))
    expect(() => combineFiles([green, weekly], 'ח1')).toThrow(/מאותו סוג/)
  })
})

describe('picked days', () => {
  it('a picked day is covered even when its file has no marks', () => {
    const file = parseWorkbook([
      ['ח1 - טבלת התנהגות שבועית - ירוק - 30/11/2026 - 30/11/2026'],
      [],
      ['ת.ז', 'שם התלמיד', 'כיתה', '1', '2'],
      [12345674, 'אברהמי נועה', 'ח1', null, null],
    ])
    const { week } = combineFiles([file], 'ח1')
    expect(withPickedDays(week, { green: '2026-11-30' }).coverDays).toEqual(['2026-11-30'])
  })
})

describe('the per-subject export without a title (subjects in alphabetical order)', () => {
  const subjectsFiles = async () => Promise.all(['green', 'yellow', 'red'].map(async (c) => parseWorkbook(await fixture(`subjects-${c}`))))
  const sorted = (xs: string[]) => [...xs].sort()

  it('reads a sheet with no name, takes the color from the cells, and keeps every subject', async () => {
    const [green, yellow, red] = await subjectsFiles()
    expect(green).toMatchObject({ className: 'ח1', color: 'green', dateless: true })
    expect(yellow.color).toBe('yellow')
    expect(red.color).toBe('red')
    expect(green.students).toHaveLength(14)
    expect(green.subjects!.map((s) => subjectTitle(s.name))).toEqual(['אנגלית', 'אנגלית', 'היסטוריה', 'ספורט', 'לשון', 'מתמטיקה'])
    expect(green.subjects![0].counts['name:אברהמי נועה']).toEqual({ green: 1 })
  })

  it('finds the two English groups and leaves subjects no one was marked in without lessons', async () => {
    const { week } = combineFiles(await subjectsFiles(), 'ח1')
    expect(week.colors).toEqual(['green', 'yellow', 'red'])
    const plan = defaultPlan(week.dateless!.subjects)
    expect(plan.map((p) => p.parallelWith ?? null)).toEqual([null, 'אנגלית - מורה א', null, null, null, null])
    expect(plan.map((p) => p.lessons)).toEqual([2, 1, 0, 1, 1, 0])
    expect(placePlan(plan).map((p) => p.lessons)).toEqual([[1, 2], [1], [], [3], [4], []])
    expect(planProblem(plan)).toBeNull()
    expect(planWarnings(plan, week.dateless!.subjects)).toEqual([])
  })

  it('in the teacher\'s order: a shorter group is not absent in the other group\'s lesson', async () => {
    const { week } = combineFiles(await subjectsFiles(), 'ח1')
    const fresh = defaultPlan(week.dateless!.subjects)
    // The real day: לשון in lesson 1, English in 2-3 (group 2 only in 2), sport in 4.
    const plan = [fresh[4], fresh[0], fresh[1], fresh[2], fresh[3], fresh[5]]
    expect(placePlan(plan).map((p) => p.lessons)).toEqual([[1], [2, 3], [2], [], [4], []])
    const done = withSummaryDay(week, '2026-12-02', plan)
    const groups = done.otherGroups!
    // Group 2 (students 6-12) wasn't in lesson 3, nor was student 13, who was in no group.
    expect(sorted([...new Set(groups.map((g) => g.fullName))])).toEqual(sorted(STUDENT_NAMES.slice(6)))
    expect(groups.every((g) => g.lesson === 3 && g.day === '2026-12-02')).toBe(true)

    const marks = done.marks.map((m) => ({ student_id: m.fullName!, day: m.day, lesson: m.lesson }))
    const missed = absences(marks, groups.map((g) => ({ student_id: g.fullName, day: g.day, lesson: g.lesson })))
    expect(missed.on('טל ליה', '2026-12-02')).toEqual([]) // group 2, everywhere they should be
    expect(missed.on('הלוי שירה', '2026-12-02')).toEqual([3]) // group 1, one English mark of two
    expect(missed.on('נחום בר', '2026-12-02')).toEqual([1, 2, 4]) // the whole day, but not group 1's lesson 3
  })

  it('starts the next upload of that weekday from the class timetable', async () => {
    const { week } = combineFiles(await subjectsFiles(), 'ח1')
    const subjects = week.dateless!.subjects
    const fresh = defaultPlan(subjects)
    const saved = timetableAfter([fresh[4], fresh[0], fresh[1], fresh[2], { ...fresh[3], start: 4 }, fresh[5]], null)
    expect(planFromTimetable(saved, subjects)).toEqual(saved)
    // Next week English group 2 had no marks and history had a lesson: lessons kept, history added.
    const nextWeek = subjects.map((s) =>
      s.name === 'אנגלית - מורה ה' ? { ...s, counts: {} } : s.name.startsWith('היסטוריה') ? { ...s, counts: { 'name:טל ליה': { green: 1 } } } : s,
    )
    const next = planFromTimetable(saved, nextWeek)
    expect(next.map((p) => p.lessons)).toEqual([1, 2, 1, 1, 1, 0])
    expect(next[2].parallelWith).toBe('אנגלית - מורה א')
    // A subject the file doesn't have stays in the timetable.
    expect(timetableAfter(next.slice(0, 3), saved).map((p) => p.name)).toEqual(saved.map((p) => p.name))
    // No timetable, or one with none of these subjects: the file's own plan.
    expect(planFromTimetable(null, subjects)).toEqual(fresh)
    expect(planFromTimetable([{ name: 'אחר', lessons: 1, start: null }], subjects)).toEqual(fresh)
  })

  it('reads several colors in one cell, and needs a color when there is no title', () => {
    const f = parseWorkbook([
      ["מס'", 'שם התלמיד', 'שכבה', 'כיתה', 'לשון - מורה'],
      ['1', 'שם אחד', 'יא', '2', 'ירוק: 1, אדום: 1'],
    ])
    expect(f.color).toBeNull()
    expect(f.subjects![0].counts['name:שם אחד']).toEqual({ green: 1, red: 1 })
    expect(() =>
      parseWorkbook([
        ["מס'", 'שם התלמיד', 'שכבה', 'כיתה', 'לשון - מורה'],
        ['1', 'שם אחד', 'יא', '2', '2'],
      ]),
    ).toThrow(NOT_A_RAMZOR_FILE)
  })

  it('an empty file without a title: its color is unknown, unless the upload has all three', async () => {
    const [green, yellow] = await subjectsFiles()
    const empty = parseWorkbook([
      ["מס'", 'שם התלמיד', 'שכבה', 'כיתה', 'לשון - מורה'],
      ['1', 'אברהמי נועה', 'ח', '1', null],
    ])
    expect(empty.color).toBeNull()
    const two = combineFiles([green, empty], 'ח1')
    expect(two.week.colors).toEqual(['green'])
    expect(two.notes.join(' ')).toMatch(/לא ידוע מאיזה צבע/)
    expect(combineFiles([green, yellow, empty], 'ח1').week.colors).toEqual(['green', 'yellow', 'red'])
    expect(() => combineFiles([empty], 'ח1')).toThrow(/אין סימונים/)
  })
})
