import { combineFiles } from './combine'
import type { Color, ParsedFile } from './types'

const file = (color: Color, over: Partial<ParsedFile> = {}): ParsedFile => ({
  className: 'יא2',
  color,
  startsOn: '2026-11-29',
  endsOn: '2026-12-05',
  students: [{ nationalId: '000000001', fullName: 'א' }],
  marks: [{ nationalId: '000000001', color, day: color === 'red' ? '2026-11-29' : null, lesson: 2 }],
  ...over,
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
