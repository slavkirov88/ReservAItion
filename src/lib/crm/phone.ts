/** Един формат за телефон в цялата система: само цифри, български номера с префикс 359. */
export function normalizePhone(raw: string | null | undefined): string | null {
  let d = (raw ?? '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('359')) return d.length >= 7 ? d : null
  if (d.startsWith('0') && d.length === 10) return `359${d.slice(1)}`
  if (d.length === 9 && (d[0] === '8' || d[0] === '9')) return `359${d}`
  return d.length >= 7 ? d : null
}
