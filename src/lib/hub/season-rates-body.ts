import { z } from 'zod'
import { isUuid } from './ids'
import { money } from './money'

export const MAX_SEASON_RATES = 100

const schema = z.object({
  rates: z.array(z.object({
    seasonId: z.string().refine(isUuid, 'Невалиден идентификатор'),
    nightlyRate: money,
    weekendRate: money.nullable().default(null),
  })).max(MAX_SEASON_RATES),
})

export type SeasonRateInput = z.infer<typeof schema>['rates'][number]

export function parseSeasonRatesBody(body: unknown): { ok: true; value: SeasonRateInput[] } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const ids = parsed.data.rates.map(r => r.seasonId.toLowerCase())
  if (new Set(ids).size !== ids.length) return { ok: false, error: 'Повтарящ се сезон' }
  return { ok: true, value: parsed.data.rates }
}
