import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { loadPromos, loadSeasonRates, loadSeasons, seasonFromRow } from '@/lib/hub/season-store'
import { parseCopyYearBody, planSeasonCopy, scaleMoney } from '@/lib/hub/price-copy'

/** Пренася сезоните от една година в следващата, заедно с цените по имоти (по желание с процент). */
export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseCopyYearBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { fromYear, percent } = parsed.value

  try {
    const seasons = await loadSeasons(ctx.db, ctx.tenantId)
    const plan = planSeasonCopy(seasons, fromYear)
    if (plan.create.length === 0 && plan.skipped.length === 0) {
      return NextResponse.json({ error: `Няма сезони, започващи през ${fromYear}` }, { status: 404 })
    }

    const { data: props, error: pErr } = await ctx.db.from('properties').select('id').eq('tenant_id', ctx.tenantId)
    if (pErr) throw new Error(pErr.message)
    const propertyIds = (props ?? []).map((p: { id: string }) => String(p.id))
    const rates = await loadSeasonRates(ctx.db, ctx.tenantId, propertyIds)

    let created = 0
    const idMap = new Map<string, string>()
    let ratesCopied = 0
    for (const c of plan.create) {
      const { data, error } = await ctx.db.from('price_seasons')
        .insert({ tenant_id: ctx.tenantId, name: c.name, start_date: c.startDate, end_date: c.endDate })
        .select('id, name, start_date, end_date').single()
      if (error || !data) throw new Error(error?.message ?? 'Неуспешен запис на сезон')
      created++
      const newId = seasonFromRow(data).id
      idMap.set(c.sourceId, newId)
      if (c.extra.length > 0) {
        const { error: xErr } = await ctx.db.from('price_season_periods')
          .insert(c.extra.map(x => ({ tenant_id: ctx.tenantId, season_id: newId, start_date: x.startDate, end_date: x.endDate })))
        if (xErr) throw new Error(xErr.message)
      }
      const rows = propertyIds.flatMap(pid => {
        const r = (rates[pid] ?? []).find(x => x.seasonId === c.sourceId)
        if (!r) return []
        return [{
          tenant_id: ctx.tenantId, property_id: pid, season_id: newId,
          nightly_rate: scaleMoney(r.nightlyRate, percent),
          weekend_rate: r.weekendRate == null ? null : scaleMoney(r.weekendRate, percent),
        }]
      })
      if (rows.length > 0) {
        const { error: rErr } = await ctx.db.from('property_season_rates').insert(rows)
        if (rErr) throw new Error(rErr.message)
        ratesCopied += rows.length
      }
    }
    // Промоциите на стария сезон важат и за новия.
    for (const promo of await loadPromos(ctx.db, ctx.tenantId)) {
      const add = promo.seasonIds.map(id => idMap.get(id)).filter((x): x is string => !!x)
      if (add.length === 0) continue
      const { error: prErr } = await ctx.db.from('stay_promos').update({ season_ids: [...promo.seasonIds, ...add] }).eq('id', promo.id).eq('tenant_id', ctx.tenantId)
      if (prErr) throw new Error(prErr.message)
    }
    return NextResponse.json({ created, ratesCopied, skipped: plan.skipped, toYear: fromYear + 1 }, { status: 201 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при копиране' }, { status: 500 })
  }
}
