import { toLoginEmail } from './LoginPage'
import { toLoginEmail as sharedToLoginEmail, usernameProblem } from '../../../../supabase/functions/_shared/login.mjs'

describe('toLoginEmail', () => {
  it('keeps an English name, lower case', () => {
    expect(toLoginEmail('  Dana ')).toBe('dana@ramzor.local')
    expect(toLoginEmail('dana@school.org')).toBe('dana@school.org')
  })

  it('turns a Hebrew name into ASCII Supabase accepts', () => {
    // יהלי in UTF-8: d7 99 d7 94 d7 9c d7 99
    expect(toLoginEmail('יהלי')).toBe('u.d799d794d79cd799@ramzor.local')
    expect(toLoginEmail(' יהלי ')).toBe(toLoginEmail('יהלי'))
  })

  it('agrees with the copy the Edge Function and scripts use, which made the logins', () => {
    for (const name of ['יהלי', 'Dana', 'dana.k', 'נועה_2', ' רון ', 'a@b.org', 'יא2']) {
      expect(toLoginEmail(name)).toBe(sharedToLoginEmail(name))
    }
  })
})

describe('usernameProblem', () => {
  it('accepts Hebrew and English names', () => {
    expect(usernameProblem('יהלי')).toBeNull()
    expect(usernameProblem('dana.k')).toBeNull()
    expect(usernameProblem('נועה_2')).toBeNull()
  })

  it('refuses what would not work at sign-in', () => {
    expect(usernameProblem('  ')).not.toBeNull()
    expect(usernameProblem('דנה כהן')).toMatch(/רווחים/)
    expect(usernameProblem('dana@school.org')).not.toBeNull()
    expect(usernameProblem('u.d799')).not.toBeNull()
    expect(usernameProblem('א'.repeat(16))).toMatch(/ארוך/)
    expect(usernameProblem('א'.repeat(15))).toBeNull()
  })
})
