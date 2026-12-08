import type { SupabaseClient } from '@supabase/supabase-js'
import type { PricingSeason, SeasonRate } from './pricing'

export interface SeasonRow { id: string; name: string; startDate: string; endDate: string }

export function seasonFromRow(r: Record<string, unknown>): SeasonRow {
  return { id: String(r.id), name: String(r.name), startDate: String(r.start_date), endDate: String(r.end_date) }
}

export const toPricingSeason = (s: SeasonRow): PricingSeason => ({ id: s.id, name: s.name, start: s.startDate, end: s.endDate })

/** Сезоните на наемателя, по начална дата. */
export async function loadSeasons(db: SupabaseClient, tenantId: string): Promise<SeasonRow[]> {
  const { data, error } = await db.from('price_seasons')
    .select('id, name, start_date, end_date')
    .eq('tenant_id', tenantId).order('start_date')
  if (error) throw new Error(error.message)
  return (data ?? []).map(seasonFromRow)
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
