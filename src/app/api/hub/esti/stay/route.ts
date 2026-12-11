import { NextResponse } from 'next/server'
import { requireTenant, type TenantContext } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { ESTI_GUEST_COLUMNS, parseEstiSubmission, personFromRow, personToRow } from '@/lib/hub/esti-guest'
import { estiStatus } from '@/lib/hub/esti-status'
import { stayColumn, stayTable } from '@/lib/hub/guest-stay'

type Kind = 'reservation' | 'block'

function target(req: Request): { kind: Kind; id: string } | null {
  const u = new URL(req.url)
  const kind = u.searchParams.get('kind')
  const id = u.searchParams.get('id')
  if ((kind !== 'reservation' && kind !== 'block') || !isUuid(id)) return null
  return { kind, id }
}

async function loadStay(ctx: TenantContext, kind: Kind, id: string) {
  const cols = kind === 'reservation'
    ? 'id, property_id, guests_count, adults, children, esti_submitted_at, esti_unlocked_at, esti_purged_at'
    : 'id, property_id, guest_info, esti_submitted_at, esti_unlocked_at, esti_purged_at'
  const { data, error } = await ctx.db.from(stayTable(kind)).select(cols).eq('id', id).maybeSingle()
  if (error || !data) return null
  const row = data as unknown as Record<string, unknown>
  let expected: number | null = null
  if (kind === 'reservation') {
    const total = row.guests_count == null ? null : Number(row.guests_count)
    const split = row.adults == null ? null : Number(row.adults) + Number(row.children ?? 0)
    expected = total && total > 0 ? total : split && split > 0 ? split : null
  } else {
    const info = (row.guest_info ?? {}) as Record<string, unknown>
    expected = info.adults == null ? null : Number(info.adults) + Number(info.children ?? 0) || null
  }
  return {
    propertyId: row.property_id == null ? null : String(row.property_id), expected,
    submittedAt: row.esti_submitted_at == null ? null : String(row.esti_submitted_at),
    unlockedAt: row.esti_unlocked_at == null ? null : String(row.esti_unlocked_at),
    purgedAt: row.esti_purged_at == null ? null : String(row.esti_purged_at),
  }
}

/** ЕСТИ състояние на един престой: гостите, статус, линк. */
export async function GET(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const t = target(req)
  if (!t) return NextResponse.json({ error: 'Невалидни параметри' }, { status: 400 })
  const stay = await loadStay(ctx, t.kind, t.id)
  if (!stay) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  if (!stay.propertyId) return NextResponse.json({ enabled: false, status: { kind: 'off' }, persons: [] })
  const { data: prop } = await ctx.db.from('properties').select('esti_enabled').eq('id', stay.propertyId).maybeSingle()
  const enabled = prop?.esti_enabled === true
  const { data: rows, error } = await ctx.db.from('esti_guests').select(ESTI_GUEST_COLUMNS).eq(stayColumn(t.kind), t.id).order('position')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const list = (rows ?? []) as unknown as Record<string, unknown>[]
  const exportedCount = list.filter(r => r.exported_at != null).length
  return NextResponse.json({
    enabled,
    expected: stay.expected,
    persons: list.map(personFromRow),
    exportedCount,
    status: estiStatus({ enabled, expected: stay.expected, count: list.length, exportedCount, submittedAt: stay.submittedAt, unlockedAt: stay.unlockedAt, purgedAt: stay.purgedAt }),
  })
}

/** Slav въвежда или поправя гостите на ръка (например от Viber). */
export async function PUT(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const t = target(req)
  if (!t) return NextResponse.json({ error: 'Невалидни параметри' }, { status: 400 })
  const stay = await loadStay(ctx, t.kind, t.id)
  if (!stay || !stay.propertyId) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  if (stay.purgedAt) return NextResponse.json({ error: 'Данните на гостите са изтрити 30 дни след напускане.' }, { status: 409 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const parsed = parseEstiSubmission(body)
  if (!parsed.ok) return NextResponse.json({ error: 'Провери полетата', errors: parsed.errors }, { status: 400 })

  const col = stayColumn(t.kind)
  const { data: existing } = await ctx.db.from('esti_guests').select('id, exported_at').eq(col, t.id)
  if ((existing ?? []).some(r => r.exported_at != null)) {
    return NextResponse.json({ error: 'Гостите вече са подадени в ЕСТИ. Промени ги ръчно в ЕСТИ.' }, { status: 409 })
  }
  const { error: delErr } = await ctx.db.from('esti_guests').delete().eq(col, t.id).is('exported_at', null)
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 })
  const rows = parsed.persons.map((p, i) => ({ ...personToRow(p, i), tenant_id: ctx.tenantId, property_id: stay.propertyId, [col]: t.id }))
  const { error: insErr } = await ctx.db.from('esti_guests').insert(rows)
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 })
  const { error: upErr } = await ctx.db.from(stayTable(t.kind)).update({ esti_submitted_at: new Date().toISOString() }).eq('id', t.id)
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

/** Ръчно отключване на кода без регистрация (или връщане назад). Тяло: { unlocked: boolean } */
export async function PATCH(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const t = target(req)
  if (!t) return NextResponse.json({ error: 'Невалидни параметри' }, { status: 400 })
  let unlocked: unknown
  try { unlocked = (await req.json())?.unlocked } catch { unlocked = undefined }
  if (typeof unlocked !== 'boolean') return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 })
  const { data, error } = await ctx.db.from(stayTable(t.kind))
    .update({ esti_unlocked_at: unlocked ? new Date().toISOString() : null }).eq('id', t.id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
