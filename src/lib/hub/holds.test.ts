import { holdExpiresAt, isExpired, reminderToSend, depositMessage, HOLD_HOURS } from './holds'

const H = 3_600_000
const t0 = new Date('2026-07-01T10:00:00Z')

describe('holds', () => {
  it('expires 24 hours after creation', () => {
    expect(HOLD_HOURS).toBe(24)
    expect(holdExpiresAt(t0)).toBe('2026-07-02T10:00:00.000Z')
  })
  it('isExpired', () => {
    expect(isExpired('2026-07-02T10:00:00.000Z', new Date(t0.getTime() + 24 * H))).toBe(true)
    expect(isExpired('2026-07-02T10:00:00.000Z', new Date(t0.getTime() + 23 * H))).toBe(false)
  })
  it('sends the 12h reminder once, then the 22h reminder once', () => {
    const exp = holdExpiresAt(t0)
    const at = (h: number) => new Date(t0.getTime() + h * H)
    expect(reminderToSend(exp, at(5), 0)).toBeNull()
    expect(reminderToSend(exp, at(12), 0)).toBe(1)
    expect(reminderToSend(exp, at(13), 1)).toBeNull()
    expect(reminderToSend(exp, at(22), 1)).toBe(2)
    expect(reminderToSend(exp, at(23), 2)).toBeNull()
  })
  it('skips straight to the 22h reminder if the 12h one was missed', () => {
    const exp = holdExpiresAt(t0)
    expect(reminderToSend(exp, new Date(t0.getTime() + 22.5 * H), 0)).toBe(2)
  })
  it('no reminder once expired', () => {
    expect(reminderToSend(holdExpiresAt(t0), new Date(t0.getTime() + 25 * H), 0)).toBeNull()
  })
  it('depositMessage contains guest, amount, iban and the property', () => {
    const m = depositMessage({
      guestName: 'Иван', property: 'Студио 1', checkIn: '2026-07-10', checkOut: '2026-07-14',
      amount: 150, iban: 'BG00TEST00000000000000', bankName: 'Банка', company: 'СЛАМАР ЕООД',
      expiresAt: holdExpiresAt(t0),
    })
    for (const s of ['Иван', 'Студио 1', '150', 'BG00TEST00000000000000', '4 нощувки']) expect(m).toContain(s)
  })
})
