import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { todayInSofia } from '@/lib/hub/dates'
import { parseGuestPatch, patchColumns } from '@/lib/crm/guest-body'
import { summarizeStays, type StayRow } from '@/lib/crm/guest-stats'

type Note = { at: string; text: string }

async function load(ctx: NonNullable<Awaited<ReturnType<typeof requireTenant>>>, id: string) {
  const { data: guest, error } = await ctx.db.from('guests')
    .select('id, name, phone, email, stage, source, notes, created_at').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (error) return { error: error.message as string }
  if (!guest) return { notFound: true as const }
  const { data: rs, error: e2 } = await ctx.db.from('reservations')
    .select('id, status, check_in_date, check_out_date, total_amount, paid_amount, channel, properties(name)')
    .eq('tenant_id', ctx.tenantId).eq('guest_id', id).order('check_in_date', { ascending: false }).limit(200)
  if (e2) return { error: e2.message }
  const stays = (rs ?? []).map(r => {
    const p = r.properties as unknown as { name?: string } | { name?: string }[] | null
    const name = Array.isArray(p) ? p[0]?.name : p?.name
    return {
      id: String(r.id), status: String(r.status), checkIn: String(r.check_in_date).slice(0, 10), checkOut: String(r.check_out_date ?? '').slice(0, 10),
      total: r.total_amount == null ? null : Number(r.total_amount), paid: r.paid_amount == null ? 0 : Number(r.paid_amount),
      channel: String(r.channel ?? ''), property: name ?? 'Имот',
    }
  })
  const { data: qs, error: e3 } = await ctx.db.from('guest_inquiries')
    .select('id, received_at, place, check_in, check_out, guests_count, message, status')
    .eq('tenant_id', ctx.tenantId).eq('guest_id', id).order('received_at', { ascending: false }).limit(100)
  if (e3) return { error: e3.message }
  const inquiries = (qs ?? []).map(q => ({
    id: String(q.id), receivedAt: String(q.received_at), place: String(q.place ?? ''), checkIn: q.check_in ? String(q.check_in).slice(0, 10) : null,
    checkOut: q.check_out ? String(q.check_out).slice(0, 10) : null, guests: q.guests_count == null ? null : Number(q.guests_count), message: String(q.message ?? ''),
  }))
  return { guest, stays, inquiries, today: todayInSofia(), stats: summarizeStays((rs ?? []) as unknown as StayRow[]) }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const r = await load(ctx, id)
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: 500 })
  if ('notFound' in r) return NextResponse.json({ error: 'Гостът не е намерен' }, { status: 404 })
  return NextResponse.json(r)
}

/** Промяна на данни, етап или нова бележка (с дата). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseGuestPatch(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const cols = patchColumns(parsed.value)
  if (parsed.value.addNote) {
    const { data: cur, error } = await ctx.db.from('guests').select('notes').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!cur) return NextResponse.json({ error: 'Гостът не е намерен' }, { status: 404 })
    const notes = (Array.isArray(cur.notes) ? cur.notes : []) as Note[]
    cols.notes = [{ at: todayInSofia(), text: parsed.value.addNote }, ...notes]
  }
  const { data, error } = await ctx.db.from('guests').update(cols).eq('id', id).eq('tenant_id', ctx.tenantId).select('id').maybeSingle()
  if (error?.code === '23505') return NextResponse.json({ error: 'Друг гост вече има този телефон' }, { status: 409 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Гостът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

/** Изтриване на ръка. Резервациите остават (връзката към госта се маха), запитванията на госта се трият с него. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('guests').delete().eq('id', id).eq('tenant_id', ctx.tenantId).select('id').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Гостът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
