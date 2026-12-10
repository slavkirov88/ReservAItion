import { passwordProblem } from './password'

describe('passwordProblem', () => {
  it('accepts a valid change', () => { expect(passwordProblem('old-pass', 'new-pass-1', 'new-pass-1')).toBeNull() })
  it('needs the current password', () => { expect(passwordProblem('', 'new-pass-1', 'new-pass-1')).toMatch(/сегашната/) })
  it('rejects short, long, mismatched and unchanged', () => {
    expect(passwordProblem('old', 'short', 'short')).toMatch(/поне 8/)
    expect(passwordProblem('old', 'a'.repeat(73), 'a'.repeat(73))).toMatch(/72/)
    expect(passwordProblem('old', 'new-pass-1', 'new-pass-2')).toMatch(/не съвпадат/)
    expect(passwordProblem('same-pass', 'same-pass', 'same-pass')).toMatch(/същата/)
  })
})
