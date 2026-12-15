import { z } from 'zod'

const ids = z.array(z.string().uuid()).max(100)

const create = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('free_nights'), minNights: z.number().int().min(2).max(60), payNights: z.number().int().min(1).max(59), seasonIds: ids }),
  z.object({ kind: z.literal('percent'), minNights: z.number().int().min(1).max(60), percent: z.number().gt(0).max(100), seasonIds: ids }),
])
export type PromoCreate = z.infer<typeof create>

export function parsePromoCreate(body: unknown): { ok: true; value: PromoCreate } | { ok: false; error: string } {
  const p = create.safeParse(body)
  if (!p.success) return { ok: false, error: 'Невалидна промоция' }
  if (p.data.kind === 'free_nights' && p.data.payNights >= p.data.minNights) return { ok: false, error: 'Платените нощувки трябва да са по-малко от нощувките в промоцията' }
  if (p.data.seasonIds.length === 0) return { ok: false, error: 'Избери поне един сезон' }
  return { ok: true, value: p.data }
}

const patch = z.object({ active: z.boolean().optional(), seasonIds: ids.optional() })

export function parsePromoPatch(body: unknown): { ok: true; value: z.infer<typeof patch> } | { ok: false; error: string } {
  const p = patch.safeParse(body)
  if (!p.success || (p.data.active === undefined && p.data.seasonIds === undefined)) return { ok: false, error: 'Невалидно тяло на заявката' }
  return { ok: true, value: p.data }
}

export function promoColumns(v: PromoCreate): Record<string, unknown> {
  return v.kind === 'free_nights'
    ? { kind: v.kind, min_nights: v.minNights, pay_nights: v.payNights, percent: null, season_ids: v.seasonIds }
    : { kind: v.kind, min_nights: v.minNights, pay_nights: null, percent: v.percent, season_ids: v.seasonIds }
}

/** Текст за списъка: "4 нощувки: плащат се 3" / "−10 % от цената". */
export function promoText(p: { kind: string; minNights: number; payNights: number | null; percent: number | null }): string {
  return p.kind === 'percent'
    ? `−${String(p.percent).replace('.', ',')} % от цената${p.minNights > 1 ? `, от ${p.minNights} нощувки` : ''}`
    : `${p.minNights} нощувки: плащат се ${p.payNights}`
}
