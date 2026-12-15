import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { loadSeasons } from '@/lib/hub/season-store'
import { parseSeasonEdit, seasonEditError } from '@/lib/hub/season-body'

/** Промяна на име и дати на сезон (и на допълнителните му периоди). Цените по имоти остават. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseSeasonEdit(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const e = parsed.value

  let seasons
  try { seasons = await loadSeasons(ctx.db, ctx.tenantId) } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Грешка при зареждане' }, { status: 500 })
  }
  const problem = seasonEditError(e, id, seasons)
  if (problem) return NextResponse.json({ error: problem }, { status: problem === 'Сезонът не е намерен' || problem === 'Периодът не е намерен' ? 404 : 409 })

  const { error } = await ctx.db.from('price_seasons')
    .update({ name: e.name, start_date: e.startDate, end_date: e.endDate }).eq('id', id).eq('tenant_id', ctx.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  for (const p of e.periods ?? []) {
    const { error: pe } = await ctx.db.from('price_season_periods')
      .update({ start_date: p.startDate, end_date: p.endDate }).eq('id', p.id).eq('season_id', id).eq('tenant_id', ctx.tenantId)
    if (pe) return NextResponse.json({ error: pe.message }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  // Сезонните цени се трият каскадно (FK ON DELETE CASCADE).
  const { data, error } = await ctx.db.from('price_seasons').delete()
    .eq('id', id).eq('tenant_id', ctx.tenantId).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data || data.length === 0) return NextResponse.json({ error: 'Сезонът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
