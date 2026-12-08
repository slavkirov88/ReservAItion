export type CountdownTone = 'ok' | 'urgent' | 'expired'

const H = 3_600_000
const M = 60_000

/** Обратно броене за задържане: червено при изтекло, кехлибарено под 24 часа. */
export function holdCountdown(expiresAt: string, now: Date): { label: string; tone: CountdownTone } {
  const ms = Date.parse(expiresAt) - now.getTime()
  if (!Number.isFinite(ms) || ms <= 0) return { label: 'Изтекло', tone: 'expired' }
  const h = Math.floor(ms / H)
  const m = Math.floor((ms % H) / M)
  return { label: h > 0 ? `Остават ${h} ч ${m} мин` : `Остават ${m} мин`, tone: ms < 24 * H ? 'urgent' : 'ok' }
}
