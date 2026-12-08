/** Чиста логика за страниците "Имоти и настройки". */
import { STALE_SYNC_HOURS } from './today'

export type ChannelHealth = 'ok' | 'stale' | 'failing' | 'none'

/** Правилото е същото като в "Днес": грешки или никога успешно = failing, над 6 ч = stale. */
export function channelHealth(link: { last_ok_at: string | null; fail_count: number } | undefined, now: Date): ChannelHealth {
  if (!link) return 'none'
  if (link.fail_count > 0 || !link.last_ok_at) return 'failing'
  if (now.getTime() - Date.parse(link.last_ok_at) > STALE_SYNC_HOURS * 3_600_000) return 'stale'
  return 'ok'
}

export function seasonsMissingRate<S extends { id: string }>(seasons: S[], rates: { seasonId: string }[]): S[] {
  const have = new Set(rates.map(r => r.seasonId))
  return seasons.filter(s => !have.has(s.id))
}

export function parseNumField(v: string): number | null {
  const t = v.trim().replace(',', '.')
  return t === '' ? null : Number(t)
}

export type SeasonRateRow = { seasonId: string; nightlyRate: number; weekendRate: number | null }

/** Редове от формата -> тяло за PUT season-rates. Празен ред се пропуска (маха цената). */
export function buildSeasonRates(
  seasons: { id: string; name: string }[],
  values: Record<string, { nightly: string; weekend: string }>,
): { ok: true; rates: SeasonRateRow[] } | { ok: false; error: string } {
  const rates: SeasonRateRow[] = []
  for (const s of seasons) {
    const v = values[s.id]
    if (!v) continue
    const nightly = parseNumField(v.nightly)
    const weekend = parseNumField(v.weekend)
    if (nightly == null && weekend == null) continue
    if (nightly == null) return { ok: false, error: `Сезон „${s.name}“: въведи нощна цена или изчисти и уикенд цената` }
    rates.push({ seasonId: s.id, nightlyRate: nightly, weekendRate: weekend })
  }
  return { ok: true, rates }
}
