import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'
import { PROPERTY_CARD_SELECT, cardFromRow } from '@/lib/hub/property-card-body'
import { loadSeasonRates } from '@/lib/hub/season-store'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const list = (cols: string) => ctx.db.from('properties')
    .select(`id, name, group_label, capacity, ical_key, active, ${cols}, owner:owners(id, name, phone, stage), channel_links(id, channel, url, last_ok_at, fail_count, last_error)`)
    .eq('active', true).order('name')
  let { data, error } = await list(PROPERTY_CARD_SELECT)
  // Миграция 035 още не е пусната: колоната за код за плащане липсва. Списъкът трябва да работи и без нея.
  if (error && /payment_code/.test(error.message)) ({ data, error } = await list(PROPERTY_CARD_SELECT.replace(', payment_code', '')))
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const rows = (data ?? []) as unknown as Record<string, unknown>[]
  let ratesByProperty: Awaited<ReturnType<typeof loadSeasonRates>>
  try {
    ratesByProperty = await loadSeasonRates(ctx.db, ctx.tenantId, rows.map(r => String(r.id)))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане на цените' }, { status: 500 })
  }
  const properties = rows.map(row => {
    const card = cardFromRow(row)
    const rest = { ...row }
    for (const k of PROPERTY_CARD_SELECT.split(', ')) delete rest[k]
    return { ...rest, ...card, seasonRates: ratesByProperty[String(row.id)] ?? [] }
  })
  return NextResponse.json({ properties })
}

const create = z.object({ name: z.string().min(1), groupLabel: z.string().nullable().optional(), capacity: z.number().int().min(1).nullable().optional() })

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const raw = await request.json().catch(() => null)
  const parsed = create.safeParse(raw)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const { data, error } = await ctx.db.from('properties')
    .insert({ tenant_id: ctx.tenantId, name: parsed.data.name, group_label: parsed.data.groupLabel ?? null, capacity: parsed.data.capacity ?? null })
    .select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ id: data.id }, { status: 201 })
}
