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
  it('reads green by day', async () => {
    const f = parseWorkbook(await fixture('green'))
    expect(f).toMatchObject({ className: 'ח1', color: 'green', startsOn: '2026-11-29', endsOn: '2026-12-05' })
    expect(f.students).toHaveLength(14)
    expect(f.marks).toHaveLength(13)
    expect(f.marks.filter((m) => m.nationalId === '012345674').map((m) => [m.day, m.lesson])).toEqual([
      ['2026-11-29', 1],
      ['2026-11-30', 2],
      ['2026-12-01', 3],
    ])
  })

  it('reads yellow by day', async () => {
    const f = parseWorkbook(await fixture('yellow'))
    expect(f.color).toBe('yellow')
    expect(f.marks).toHaveLength(8)
    expect(f.marks.every((m) => m.day !== null)).toBe(true)
    expect(new Set(f.marks.map((m) => m.lesson))).toEqual(new Set([2, 3, 4, 7]))
  })

  it('reads green and yellow without days (lesson numbers for the whole week)', () => {
    const f = parseWorkbook([
      ['יא2 - טבלת התנהגות שבועית - ירוק - 29/11/2026 - 05/12/2026'],
      [''],
      ['ת.ז', 'שם התלמיד', 'כיתה', '1', '2', '3', '4', '6'],
      [218970887, 'ארזי סתיו', 'יא2', 'V', 'V', null, null, 'V'],
      [''],
    ])
    expect(f.marks.map((m) => [m.day, m.lesson])).toEqual([[null, 1], [null, 2], [null, 6]])
    expect(f).toMatchObject({ undated: true, suggestedDay: null })
  })

  it('reads a daily export: the week around its day, and that day as the suggestion', () => {
    const f = parseWorkbook([
      ['יא2 - טבלת התנהגות שבועית - אדום - 01/12/2026 - 01/12/2026'],
      [''],
      ['ת.ז', 'שם התלמיד', 'כיתה', '1', '2'],
      [218970887, 'ארזי סתיו', 'יא2', 'V', null],
    ])
    expect(f).toMatchObject({ startsOn: '2026-11-29', endsOn: '2026-12-05', undated: true, suggestedDay: '2026-12-01' })
    expect(f.marks).toEqual([{ nationalId: '218970887', color: 'red', day: null, lesson: 1 }])
  })

  it('marks a fully dated file as dated', async () => {
    expect(parseWorkbook(await fixture('red'))).toMatchObject({ undated: false, suggestedDay: null })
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

  it('reads green and yellow by day, like red', () => {
    const f = parseWorkbook([
      ['יא2 - טבלת התנהגות שבועית - ירוק - 29/11/2026 - 05/12/2026'],
      [''],
      [...head, '29/11/2026 (א׳)', '1', '2', '3', '30/11/2026 (ב׳)', '1', '2', '3'],
      [218970887, 'ארזי סתיו', 'יא2', null, 'V', null, null, null, null, 'V', 'V'],
      [''],
    ])
    expect(f.marks).toEqual([
      { nationalId: '218970887', color: 'green', day: '2026-11-29', lesson: 1 },
      { nationalId: '218970887', color: 'green', day: '2026-11-30', lesson: 2 },
      { nationalId: '218970887', color: 'green', day: '2026-11-30', lesson: 3 },
    ])
  })

  it('rejects a day outside the week in the title', () => {
    expect(() =>
      parseWorkbook([
        ['יא2 - טבלת התנהגות שבועית - צהוב - 29/11/2026 - 05/12/2026'],
        [''],
        [...head, '07/12/2026 (ב׳)', '1'],
        [218970887, 'ארזי סתיו', 'יא2', null, 'V'],
      ]),
    ).toThrow(NOT_A_RAMZOR_FILE)
  })
})

describe('parseWorkbook on the event-detail export', () => {
  it('reads the fixture despite its empty <fill/> style', async () => {
    const f = parseWorkbook(await fixture('events'))
    expect(f).toMatchObject({ className: 'ח1', events: true, color: null, undated: false })
    // 26/11 (Thursday) to 02/12: the Sunday-to-Saturday weeks around them.
    expect(f).toMatchObject({ startsOn: '2026-11-22', endsOn: '2026-12-05' })
    expect(f.students).toHaveLength(14)
    const count = (k: string) => f.marks.filter((m) => m.color === k).length
    expect([count('green'), count('yellow'), count('red'), count('absent')]).toEqual([4, 4, 4, 4])
    expect(f.ignored).toEqual([
      { label: 'הפרעה', count: 2 },
      { label: 'חיזוק חיובי', count: 1 },
      { label: 'איחור', count: 1 },
      { label: 'נוכחות בפרטני', count: 1 },
    ])
  })

  it('keeps each event with its own date, lesson and details', async () => {
    const f = parseWorkbook(await fixture('events'))
    const late = f.marks.filter((m) => m.day === '2026-11-29' && m.lesson === 1 && m.nationalId === '325501987')
    expect(late.map((m) => m.color).sort()).toEqual(['absent', 'yellow'])
    expect(late.find((m) => m.color === 'yellow')).toMatchObject({ subject: 'אנגלית', teacher: 'מורה א', note: 'איחור של 25 דקות' })
    // "ללא הערות" is no justification.
    expect(f.marks.every((m) => m.justification === undefined)).toBe(true)
    // IDs are strings in the file and still padded to 9 digits.
    expect(f.students[1]).toEqual({ nationalId: '012345674', fullName: 'אברהמי נועה' })
  })

  it('reads the class from שכבה and כיתה when the title has none, and stops at an empty first cell', () => {
    const f = parseWorkbook([
      [''],
      [''],
      ["מס'", 'ת.ז', 'שם התלמיד', 'שכבה', 'כיתה', ' שם המורה', 'מקצוע', 'תאריך', 'מספר שיעור', 'נושא השיעור', 'סוג האירוע', 'הצדקה', 'הוצדק ע"י', 'הערה מילולית'],
      ['1', '218970887', ' ארזי  סתיו ', 'יא', '2', ' מורה ', 'אנגלית', '01/12/2026', '3', '', 'אדום', 'ללא הערות', '', ' נכח אבל לא עבד '],
      ['', ''],
      ['2', '218970887', 'ארזי סתיו', 'יא', '2', '', '', '02/12/2026', '3', '', 'ירוק', '', '', ''],
    ])
    expect(f.className).toBe('יא2')
    expect(f.marks).toEqual([
      { nationalId: '218970887', color: 'red', day: '2026-12-01', lesson: 3, subject: 'אנגלית', teacher: 'מורה', topic: undefined, justification: undefined, note: 'נכח אבל לא עבד' },
    ])
    expect(f.students[0].fullName).toBe('ארזי סתיו')
  })
})

describe('ignoredNote', () => {
  it('names the biggest type and counts the rest', async () => {
    const { ignoredNote } = await import('./parseWorkbook')
    expect(ignoredNote([{ label: 'חיזוק חיובי', count: 31 }, { label: 'הפרעה', count: 15 }, { label: 'איחור', count: 12 }, { label: 'נוכחות בפרטני', count: 1 }])).toBe(
      "31 אירועי 'חיזוק חיובי' ו־28 אחרים לא נקלטו, כי הם לא חלק מהרמזור",
    )
    expect(ignoredNote([])).toBeNull()
  })
})
