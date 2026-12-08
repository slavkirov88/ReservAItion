import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parseSeasonRatesBody } from '@/lib/hub/season-rates-body'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseSeasonRatesBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const rates = parsed.value

  const { data: prop, error: pErr } = await ctx.db.from('properties').select('id').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 })
  if (!prop) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  const { data: seasons, error: sErr } = await ctx.db.from('price_seasons').select('id').eq('tenant_id', ctx.tenantId)
  if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 })
  const own = new Set((seasons ?? []).map((s: { id: string }) => String(s.id).toLowerCase()))
  if (rates.some(r => !own.has(r.seasonId.toLowerCase()))) {
    return NextResponse.json({ error: 'Сезонът не е намерен' }, { status: 404 })
  }

  if (rates.length > 0) {
    const { error } = await ctx.db.from('property_season_rates').upsert(
      rates.map(r => ({ tenant_id: ctx.tenantId, property_id: id, season_id: r.seasonId, nightly_rate: r.nightlyRate, weekend_rate: r.weekendRate })),
      { onConflict: 'property_id,season_id' },
    )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Replace: цените на сезони, които не са в списъка, се махат (изчистен ред).
  let del = ctx.db.from('property_season_rates').delete().eq('tenant_id', ctx.tenantId).eq('property_id', id)
  if (rates.length > 0) del = del.not('season_id', 'in', `(${rates.map(r => r.seasonId).join(',')})`)
  const { error: dErr } = await del
  if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
