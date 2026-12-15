import type { SupabaseClient } from '@supabase/supabase-js'
import type { SeasonRate, StayPromo } from './pricing'
import type { SeasonPeriod } from './season-periods'

export { seasonPeriods, toPricingSeasons } from './season-periods'

export interface SeasonRow { id: string; name: string; startDate: string; endDate: string; extra: SeasonPeriod[]; promos: StayPromo[] }

export function seasonFromRow(r: Record<string, unknown>, extra: SeasonPeriod[] = [], promos: StayPromo[] = []): SeasonRow {
  return { id: String(r.id), name: String(r.name), startDate: String(r.start_date), endDate: String(r.end_date), extra, promos }
}

/** Сезоните на наемателя, по начална дата. */
export async function loadSeasons(db: SupabaseClient, tenantId: string): Promise<SeasonRow[]> {
  const { data, error } = await db.from('price_seasons')
    .select('id, name, start_date, end_date')
    .eq('tenant_id', tenantId).order('start_date')
  if (error) throw new Error(error.message)
  // Допълнителните периоди; ако таблицата още я няма (миграция 032), сезоните работят с един период.
  const extra: Record<string, SeasonPeriod[]> = {}
  const { data: more, error: moreErr } = await db.from('price_season_periods')
    .select('id, season_id, start_date, end_date')
    .eq('tenant_id', tenantId).order('start_date')
  if (!moreErr) {
    for (const r of (more ?? []) as Record<string, unknown>[]) {
      ;(extra[String(r.season_id)] ??= []).push({ id: String(r.id), startDate: String(r.start_date), endDate: String(r.end_date) })
    }
  }
  const promos = (await loadPromos(db, tenantId)).filter(x => x.active)
  return (data ?? []).map(r => {
    const id = String((r as Record<string, unknown>).id)
    return seasonFromRow(r, extra[id] ?? [], promos.filter(x => x.seasonIds.includes(id)).map(x => ({ id: x.id, kind: x.kind, minNights: x.minNights, payNights: x.payNights, percent: x.percent })))
  })
}

export interface PromoRow extends StayPromo { seasonIds: string[]; active: boolean }

export function promoFromRow(r: Record<string, unknown>): PromoRow {
  return {
    id: String(r.id), kind: r.kind === 'percent' ? 'percent' : 'free_nights',
    minNights: Number(r.min_nights), payNights: r.pay_nights == null ? null : Number(r.pay_nights),
    percent: r.percent == null ? null : Number(r.percent),
    seasonIds: Array.isArray(r.season_ids) ? (r.season_ids as unknown[]).map(String) : [], active: r.active !== false,
  }
}

/** Промоциите на наемателя; ако таблицата още я няма (миграция 033), няма промоции. */
export async function loadPromos(db: SupabaseClient, tenantId: string): Promise<PromoRow[]> {
  const { data, error } = await db.from('stay_promos')
    .select('id, kind, min_nights, pay_nights, percent, season_ids, active')
    .eq('tenant_id', tenantId).order('created_at')
  if (error) return []
  return ((data ?? []) as Record<string, unknown>[]).map(promoFromRow)
}

export interface PropertySeasonRate { seasonId: string; nightlyRate: number; weekendRate: number | null }

/** Сезонните цени за дадени имоти (една заявка). propertyId -> списък. */
export async function loadSeasonRates(db: SupabaseClient, tenantId: string, propertyIds: string[]): Promise<Record<string, PropertySeasonRate[]>> {
  const out: Record<string, PropertySeasonRate[]> = {}
  if (propertyIds.length === 0) return out
  const { data, error } = await db.from('property_season_rates')
    .select('property_id, season_id, nightly_rate, weekend_rate')
    .eq('tenant_id', tenantId).in('property_id', propertyIds)
  if (error) throw new Error(error.message)
  for (const r of (data ?? []) as Record<string, unknown>[]) {
    const pid = String(r.property_id)
    ;(out[pid] ??= []).push({
      seasonId: String(r.season_id),
      nightlyRate: Number(r.nightly_rate),
      weekendRate: r.weekend_rate == null ? null : Number(r.weekend_rate),
    })
  }
  return out
}

/** Списък -> карта по сезон, във формата на suggestTotal. */
export function ratesToMap(list: PropertySeasonRate[] | undefined): Record<string, SeasonRate> {
  const m: Record<string, SeasonRate> = {}
  for (const r of list ?? []) m[r.seasonId] = { nightlyRate: r.nightlyRate, weekendRate: r.weekendRate }
  return m
}
