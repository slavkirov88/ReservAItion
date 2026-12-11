export interface EstiStatusInput {
  enabled: boolean
  /** Колко души са в резервацията; null ако не знаем (Booking, Airbnb). */
  expected: number | null
  count: number
  exportedCount: number
  submittedAt: string | null
  unlockedAt: string | null
  /** Кога личните данни са изтрити (30 дни след напускане). */
  purgedAt?: string | null
}

export type EstiStatus =
  | { kind: 'off' }
  | { kind: 'missing' | 'partial' | 'done' | 'unlocked' | 'purged'; label: string; warn: string | null; exported: boolean }

/** Отключен ли е кодът за вратата: гостът е изпратил регистрацията или Slav я е отключил. */
export const estiCleared = (submittedAt: string | null, unlockedAt: string | null) => submittedAt != null || unlockedAt != null

export function estiStatus(i: EstiStatusInput): EstiStatus {
  if (!i.enabled) return { kind: 'off' }
  if (i.purgedAt != null && i.count === 0) return { kind: 'purged', label: 'ЕСТИ: данните са изтрити', warn: null, exported: true }
  const exported = i.count > 0 && i.exportedCount === i.count
  const partialExport = i.exportedCount > 0 && i.exportedCount < i.count
  const exportWarn = partialExport ? 'Част от гостите не са подадени в ЕСТИ' : null
  if (i.submittedAt != null || i.count > 0) {
    if (i.expected != null && i.count < i.expected) {
      return { kind: 'partial', label: `ЕСТИ ${i.count}/${i.expected}`, warn: `Регистрирани ${i.count} от ${i.expected} гости`, exported }
    }
    if (i.submittedAt == null && i.unlockedAt == null) {
      return { kind: 'partial', label: `ЕСТИ ${i.count}`, warn: 'Гостът още не е изпратил регистрацията', exported }
    }
    return { kind: 'done', label: exported ? 'ЕСТИ ✓ подадено' : 'ЕСТИ ✓', warn: exportWarn, exported }
  }
  if (i.unlockedAt != null) return { kind: 'unlocked', label: 'Отключено без ЕСТИ', warn: null, exported: false }
  return { kind: 'missing', label: 'ЕСТИ липсва', warn: null, exported: false }
}
