import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { loadSeasons, seasonFromRow } from '@/lib/hub/season-store'
import { overlapsExisting, parseSeasonBody } from '@/lib/hub/season-body'
import { allRanges } from '@/lib/hub/season-periods'

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json({ seasons: await loadSeasons(ctx.db, ctx.tenantId) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseSeasonBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  let existing
  try { existing = await loadSeasons(ctx.db, ctx.tenantId) } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане' }, { status: 500 })
  }
  const clash = overlapsExisting(b, allRanges(existing))
  if (clash) {
    return NextResponse.json({ error: `Датите се застъпват със сезон „${clash.name}“ (${dmy(clash.startDate)} - ${dmy(clash.endDate)})` }, { status: 409 })
  }

  const { data, error } = await ctx.db.from('price_seasons')
    .insert({ tenant_id: ctx.tenantId, name: b.name, start_date: b.startDate, end_date: b.endDate })
    .select('id, name, start_date, end_date').single()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Неуспешен запис' }, { status: 500 })
  return NextResponse.json({ season: seasonFromRow(data) }, { status: 201 })
}
