import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'
import { fromMs, nightsBetween, toMs } from '@/lib/hub/dates'
import { findAvailability, type AvailabilityProperty } from '@/lib/hub/availability'
import { loadOccupancyMany } from '@/lib/hub/occupancy-store'
import type { PricingSeason } from '@/lib/hub/pricing'
import { loadSeasonRates, loadSeasons, ratesToMap, toPricingSeasons } from '@/lib/hub/season-store'

const MAX_NIGHTS = 60
const realDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d => fromMs(toMs(d)) === d)
const query = z.object({
  from: realDay,
  to: realDay,
  guests: z.coerce.number().int().min(1).max(100).optional(),
  city: z.string().max(200).optional(),
  building: z.string().max(200).optional(),
})

const num = (v: unknown): number | null => (v == null ? null : Number(v))

export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const sp = new URL(request.url).searchParams
  const raw: Record<string, string> = {}
  for (const k of ['from', 'to', 'guests', 'city', 'building']) {
    const v = sp.get(k)
    if (v != null && v !== '') raw[k] = v
  }
  const parsed = query.safeParse(raw)
  if (!parsed.success) return NextResponse.json({ error: 'Невалидни параметри' }, { status: 400 })
  const q = parsed.data
  if (q.to <= q.from) return NextResponse.json({ error: 'Напускането трябва да е след пристигането' }, { status: 400 })
  const nights = nightsBetween(q.from, q.to)
  if (nights > MAX_NIGHTS) return NextResponse.json({ error: `Периодът не може да е над ${MAX_NIGHTS} нощувки` }, { status: 400 })

  const { data, error } = await ctx.db.from('properties')
    .select('id, name, city, building, capacity_guests, nightly_rate, weekend_rate, cleaning_fee, min_stay')
    .eq('tenant_id', ctx.tenantId).eq('active', true).order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const properties: AvailabilityProperty[] = (data ?? []).map((r: Record<string, unknown>) => ({
    id: String(r.id), name: String(r.name),
    city: r.city == null ? null : String(r.city), building: r.building == null ? null : String(r.building),
    capacityGuests: num(r.capacity_guests), nightlyRate: num(r.nightly_rate), weekendRate: num(r.weekend_rate),
    cleaningFee: num(r.cleaning_fee), minStay: num(r.min_stay),
  }))

  let seasons: PricingSeason[] = []
  try {
    seasons = (await loadSeasons(ctx.db, ctx.tenantId)).flatMap(toPricingSeasons)
    const rates = await loadSeasonRates(ctx.db, ctx.tenantId, properties.map(p => p.id))
    for (const p of properties) p.seasonRates = ratesToMap(rates[p.id])
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане на цените' }, { status: 500 })
  }

  let occupancy
  try {
    occupancy = await loadOccupancyMany(ctx.db, properties.map(p => p.id), q.from, q.to)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при проверка на заетостта' }, { status: 500 })
  }

  const { free, almostFree } = findAvailability({ ...q, properties, seasons, occupancy })
  return NextResponse.json({ free, almostFree, from: q.from, to: q.to, nights })
}
