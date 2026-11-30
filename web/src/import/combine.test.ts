import { combineFiles, withPickedDays } from './combine'
import type { Color, ParsedFile } from './types'

// Red comes by day; green and yellow here come without dates, like the first real export.
const file = (color: Color, over: Partial<ParsedFile> = {}): ParsedFile => ({
  className: 'יא2',
  color,
  startsOn: '2026-11-29',
  endsOn: '2026-12-05',
  students: [{ nationalId: '000000001', fullName: 'א' }],
  marks: [{ nationalId: '000000001', color, day: color === 'red' ? '2026-11-29' : null, lesson: 2 }],
  undated: color !== 'red',
  suggestedDay: null,
  ...over,
})

describe('files without dates', () => {
  it('asks for a day for each undated file, suggesting the one day the dated marks are on', () => {
    const { week } = combineFiles([file('green'), file('red')], 'יא2')
    expect(week.undated).toEqual([{ color: 'green', suggestedDay: '2026-11-29' }])
  })

  it('suggests nothing when the dated marks span several days', () => {
    const red = file('red', {
      marks: [
        { nationalId: '000000001', color: 'red', day: '2026-11-29', lesson: 2 },
        { nationalId: '000000001', color: 'red', day: '2026-11-30', lesson: 3 },
      ],
    })
    expect(combineFiles([file('yellow'), red], 'יא2').week.undated).toEqual([{ color: 'yellow', suggestedDay: null }])
  })

  it("prefers the day a daily file's title names", () => {
    const green = file('green', { suggestedDay: '2026-12-01' })
    expect(combineFiles([green, file('red')], 'יא2').week.undated[0].suggestedDay).toBe('2026-12-01')
  })

  it('gives the picked day to the undated marks, and refuses a missing or foreign day', () => {
    const { week } = combineFiles([file('green'), file('yellow'), file('red')], 'יא2')
    const done = withPickedDays(week, { green: '2026-11-30', yellow: '2026-12-02' })
    expect(done.marks.map((m) => `${m.color}:${m.day}`)).toEqual(['green:2026-11-30', 'yellow:2026-12-02', 'red:2026-11-29'])
    expect(done.undated).toEqual([])
    expect(() => withPickedDays(week, { green: '2026-11-30' })).toThrow('בחרו באיזה יום היו הסימונים הצהובים')
    expect(() => withPickedDays(week, { green: '2026-12-06', yellow: '2026-11-30' })).toThrow('לא נמצא בשבוע')
  })
})

describe('combineFiles', () => {
  it('merges three files of one week', () => {
    const { week, notes } = combineFiles([file('red'), file('green'), file('yellow')], 'יא2')
    expect(week.colors).toEqual(['green', 'yellow', 'red'])
    expect(week.students).toHaveLength(1)
    expect(week.marks).toHaveLength(3)
    expect(notes).toEqual([])
  })

  it('notes a missing color without failing', () => {
    const { week, notes } = combineFiles([file('red')], 'יא2')
    expect(week.colors).toEqual(['red'])
    expect(notes[0]).toContain('ירוק ו' + 'צהוב')
  })

  it('needs one file per color', () => {
    expect(() => combineFiles([file('red'), file('red')], 'יא2')).toThrow('נבחרו שני קבצים בצבע אדום')
  })

  it('needs one class and one week', () => {
    expect(() => combineFiles([file('red'), file('green', { className: 'יא3' })], 'יא2')).toThrow('כיתות שונות')
    expect(() =>
      combineFiles([file('red'), file('green', { startsOn: '2026-12-06', endsOn: '2026-12-12' })], 'יא2'),
    ).toThrow('הקבצים שייכים לשבועות שונים: 29/11–05/12 ו־06/12–12/12')
  })

  it("rejects another class's files", () => {
    expect(() => combineFiles([file('red', { className: 'יב1' })], 'יא2')).toThrow(
      'הקובץ הזה של כיתה יב1, והכיתה שלך היא יא2',
    )
  })

  it('rejects a range that is not one week, and more than three files', () => {
    expect(() => combineFiles([file('red', { endsOn: '2026-12-06' })], 'יא2')).toThrow('שבוע אחד')
    expect(() => combineFiles([file('red'), file('green'), file('yellow'), file('red')], 'יא2')).toThrow('עד שלושה')
  })
})
