// @vitest-environment node
import readXlsxFile from 'read-excel-file/node'
import { NOT_A_RAMZOR_FILE, normalizeNationalId, parseWorkbook } from './parseWorkbook'

const fixture = async (name: string) => {
  const sheets = await readXlsxFile(
      // A file URL's pathname is "/C:/..." on Windows; drop that leading slash.
      decodeURIComponent(new URL(`../../../fixtures/${name}.xlsx`, import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'),
    )
  return sheets[0].data as unknown[][]
}

describe('parseWorkbook on the fixtures', () => {
  it('reads the green layout', async () => {
    const f = parseWorkbook(await fixture('green'))
    expect(f).toMatchObject({ className: 'ח1', color: 'green', startsOn: '2026-11-29', endsOn: '2026-12-05' })
    expect(f.students).toHaveLength(14)
    expect(f.marks).toHaveLength(13)
    expect(f.marks.every((m) => m.day === null)).toBe(true)
    expect(f.marks.filter((m) => m.nationalId === '012345674').map((m) => m.lesson)).toEqual([1, 2, 3])
  })

  it('reads the yellow layout, lessons from the headers', async () => {
    const f = parseWorkbook(await fixture('yellow'))
    expect(f.color).toBe('yellow')
    expect(f.marks).toHaveLength(8)
    expect(new Set(f.marks.map((m) => m.lesson))).toEqual(new Set([2, 3, 4, 7]))
  })

  it('reads the red layout: a day header, then its lesson columns', async () => {
    const f = parseWorkbook(await fixture('red'))
    expect(f.color).toBe('red')
    expect(f.marks).toHaveLength(9)
    const yoav = f.marks.filter((m) => m.nationalId === '204518732')
    expect(yoav).toEqual([
      { nationalId: '204518732', color: 'red', day: '2026-11-29', lesson: 2 },
      { nationalId: '204518732', color: 'red', day: '2026-11-29', lesson: 3 },
      { nationalId: '204518732', color: 'red', day: '2026-11-30', lesson: 5 },
    ])
    expect(f.marks.find((m) => m.lesson === 0)).toMatchObject({ day: '2026-11-30' })
  })

  it('pads IDs that lost their leading zeros', async () => {
    const f = parseWorkbook(await fixture('green'))
    expect(f.students[0]).toEqual({ nationalId: '012345674', fullName: 'אברהמי נועה' })
    expect(normalizeNationalId(1234)).toBe('000001234')
    expect(normalizeNationalId('012345674')).toBe('012345674')
    expect(normalizeNationalId('1234567890')).toBeNull()
  })
})

describe('parseWorkbook on hand-written rows', () => {
  const head = ['ת.ז', 'שם התלמיד', 'כיתה']
  it('tolerates en-dashes and extra spaces in A1', () => {
    const f = parseWorkbook([
      ['  יב1  –  טבלת התנהגות שבועית –  צהוב —  6/12/2026 -  12/12/2026 '],
      [''],
      [...head, '3'],
      [123456782, ' כהן   דנה ', 'יב1', 'V'],
      [''],
    ])
    expect(f).toMatchObject({ className: 'יב1', color: 'yellow', startsOn: '2026-12-06', endsOn: '2026-12-12' })
    expect(f.students[0].fullName).toBe('כהן דנה')
  })

  it('rejects a file that is not a weekly export', () => {
    expect(() => parseWorkbook([['רשימת ציונים'], [], ['שם', 'ציון']])).toThrow(NOT_A_RAMZOR_FILE)
    expect(() => parseWorkbook([])).toThrow(NOT_A_RAMZOR_FILE)
    expect(() =>
      parseWorkbook([['יא2 - טבלת התנהגות שבועית - ירוק - 29/11/2026 - 05/12/2026'], [], ['שם', 'כיתה']]),
    ).toThrow(NOT_A_RAMZOR_FILE)
  })

  it('rejects unknown column headers', () => {
    expect(() =>
      parseWorkbook([['יא2 - טבלת התנהגות שבועית - ירוק - 29/11/2026 - 05/12/2026'], [], [...head, 'הערות'], [1, 'א', 'יא2', '']]),
    ).toThrow(NOT_A_RAMZOR_FILE)
  })
})
