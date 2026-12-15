import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { loadSeasons } from '@/lib/hub/season-store'
import { overlapsExisting, parsePeriodBody } from '@/lib/hub/season-body'
import { allRanges } from '@/lib/hub/season-periods'

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

/** Добавя още един период към сезон (напр. септември към юни). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parsePeriodBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  let seasons
  try { seasons = await loadSeasons(ctx.db, ctx.tenantId) } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане' }, { status: 500 })
  }
  if (!seasons.some(s => s.id === id)) return NextResponse.json({ error: 'Сезонът не е намерен' }, { status: 404 })
  const clash = overlapsExisting(parsed.value, allRanges(seasons))
  if (clash) {
    return NextResponse.json({ error: `Датите се застъпват със сезон „${clash.name}“ (${dmy(clash.startDate)} - ${dmy(clash.endDate)})` }, { status: 409 })
  }
  const { data, error } = await ctx.db.from('price_season_periods')
    .insert({ tenant_id: ctx.tenantId, season_id: id, start_date: parsed.value.startDate, end_date: parsed.value.endDate })
    .select('id').single()
  if (error || !data) {
    const missing = error?.message.includes('price_season_periods')
    return NextResponse.json({ error: missing ? 'Първо пусни миграция 032 в Supabase' : (error?.message ?? 'Неуспешен запис') }, { status: 500 })
  }
  return NextResponse.json({ id: data.id }, { status: 201 })
}
