import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { loadPromos } from '@/lib/hub/season-store'
import { parsePromoCreate, promoColumns } from '@/lib/hub/promo-body'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ promos: await loadPromos(ctx.db, ctx.tenantId) })
}

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parsePromoCreate(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data: own, error: sErr } = await ctx.db.from('price_seasons').select('id').eq('tenant_id', ctx.tenantId)
  if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 })
  const ids = new Set((own ?? []).map((s: { id: string }) => String(s.id)))
  if (parsed.value.seasonIds.some(id => !ids.has(id))) return NextResponse.json({ error: 'Сезонът не е намерен' }, { status: 404 })

  const { data, error } = await ctx.db.from('stay_promos').insert({ tenant_id: ctx.tenantId, ...promoColumns(parsed.value) }).select('id').single()
  if (error || !data) {
    const missing = error?.message.includes('stay_promos')
    return NextResponse.json({ error: missing ? 'Първо пусни миграция 033 в Supabase' : (error?.message ?? 'Неуспешен запис') }, { status: 500 })
  }
  return NextResponse.json({ id: data.id }, { status: 201 })
}
