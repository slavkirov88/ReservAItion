/** Кодът за плащане на имота: зададеният ръчно, иначе последното число в името („Студио 222“ → „222“), иначе самото име. */
export function paymentCodeOf(name: string, code?: string | null): string {
  const own = (code ?? '').trim()
  if (own) return own
  const nums = name.match(/\d+/g)
  if (nums && nums.length > 0) return nums[nums.length - 1]
  return name.trim()
}

/** „222“, „222 и 224“, „222, 224 и 226“. Повторените кодове се махат. */
export function joinCodes(codes: string[]): string {
  const list = codes.map(c => c.trim()).filter((c, i, a) => c !== '' && a.indexOf(c) === i)
  if (list.length <= 1) return list[0] ?? ''
  return `${list.slice(0, -1).join(', ')} и ${list[list.length - 1]}`
}

/**
 * Разпределя общото капаро между апартаментите пропорционално на цената им (в центове, последният взема остатъка).
 * Ако някоя цена липсва или всички са 0, разпределя поравно.
 */
export function splitDeposit(deposit: number, totals: (number | null)[]): number[] {
  const n = totals.length
  if (n === 0) return []
  const cents = Math.round(deposit * 100)
  const sum = totals.reduce<number>((a, t) => a + (t ?? 0), 0)
  const weights = totals.some(t => t == null || t <= 0) || sum <= 0 ? totals.map(() => 1) : totals.map(t => t as number)
  const wSum = weights.reduce((a, w) => a + w, 0)
  const out: number[] = []
  let used = 0
  weights.forEach((w, i) => {
    const part = i === n - 1 ? cents - used : Math.round((cents * w) / wSum)
    used += part
    out.push(part / 100)
  })
  return out
}
