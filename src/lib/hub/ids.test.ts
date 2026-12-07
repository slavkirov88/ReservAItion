import { isUuid } from './ids'

describe('isUuid', () => {
  it('приема валиден UUID', () => {
    expect(isUuid('123e4567-e89b-42d3-a456-426614174000')).toBe(true)
  })
  it('отхвърля не-UUID', () => {
    expect(isUuid('p1')).toBe(false)
    expect(isUuid('')).toBe(false)
    expect(isUuid('123e4567-e89b-42d3-a456-42661417400')).toBe(false)
    expect(isUuid("123e4567-e89b-42d3-a456-426614174000' or 1=1")).toBe(false)
  })
})
