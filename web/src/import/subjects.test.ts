// @vitest-environment node
import readXlsxFile from 'read-excel-file/node'
import { NOT_A_RAMZOR_FILE, parseWorkbook } from './parseWorkbook'
import { combineFiles, withPickedDays } from './combine'
import { defaultPlan, lessonsIn, placePlan, planProblem, subjectTitle, withSummaryDay } from './subjects'
import { todayISO } from '@/lib/dates'

const fixture = async (name: string) => {
  const sheets = await readXlsxFile(
    decodeURIComponent(new URL(`../../../fixtures/${name}.xlsx`, import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'),
  )
  return sheets[0].data as unknown[][]
}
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
    expect(green.subjects![0].counts['name:אברהמי נועה']).toBe(2)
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
    expect(planProblem(reordered, week.dateless!.subjects)).toBeNull()
  })

  it('says what is wrong with a plan', async () => {
    const { week } = combineFiles(await summary(), 'ח1')
    const subjects = week.dateless!.subjects
    const plan = defaultPlan(subjects)
    expect(planProblem([{ ...plan[0], lessons: 1 }, ...plan.slice(1)], subjects)).toMatch(/אנגלית.*לפחות 2/)
    expect(planProblem([plan[0], { ...plan[1], start: 2 }, ...plan.slice(2)], subjects)).toMatch(/באותו|שניהם בשיעור 2/)
    expect(planProblem([{ ...plan[0], start: 12 }, ...plan.slice(1)], subjects)).toMatch(/עוברים את שיעור 12/)
    expect(() => withSummaryDay(week, '2026-12-02', [{ ...plan[0], lessons: 1 }, ...plan.slice(1)])).toThrow()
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
