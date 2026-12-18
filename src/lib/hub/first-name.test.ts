import { firstNameOf, greeting } from './first-name'

describe('first-name', () => {
  it('takes only the first name', () => {
    expect(firstNameOf('Иван Петров')).toBe('Иван')
    expect(firstNameOf('  Мария   Иванова Петрова ')).toBe('Мария')
  })
  it('keeps a single name and handles empty', () => {
    expect(firstNameOf('Иван')).toBe('Иван')
    expect(firstNameOf('')).toBe('')
    expect(firstNameOf(null)).toBe('')
  })
  it('greets by first name or plainly', () => {
    expect(greeting('Иван Петров')).toBe('Здравейте, Иван!')
    expect(greeting('')).toBe('Здравейте!')
  })
})
