import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireTenant } from '@/lib/hub/db'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { findClash } from '@/lib/hub/conflicts'
import { endOfDaySofia } from '@/lib/hub/holds'
import { isUuid } from '@/lib/hub/ids'
import { loadOccupancy } from '@/lib/hub/occupancy-store'
import { parseReservationUpdateBody } from '@/lib/hub/reservation-update-body'
import { attachGroupDeposits } from '@/lib/hub/group-deposit'
import { LIST_SELECT, toListRow } from '@/lib/hub/reservation-list'

const day = (v: unknown): string => String(v).slice(0, 10)
const clashText = (c: { source: string; label: string; start: string; end: string }) =>
  `Датите са заети: ${c.source} (${c.label}) ${c.start} до ${c.end}`

async function clashFor(db: SupabaseClient, propertyId: string, checkIn: string, checkOut: string, selfId: string) {
  // Същата проверка като при създаване (POST /reservations), но без самата резервация.
  return findClash(await loadOccupancy(db, propertyId, addDays(checkIn, -1)), { start: checkIn, end: checkOut }, selfId)
}

/** Една резервация във вида на реда от списъка (мобилната страница от Телеграм линка). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  // RLS пази от чужди резервации
  const { data, error } = await ctx.db.from('reservations').select(LIST_SELECT)
    .eq('id', id).eq('tenant_id', ctx.tenantId).not('property_id', 'is', null).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Резервацията не е намерена' }, { status: 404 })
  return NextResponse.json({ today: todayInSofia(), reservation: (await attachGroupDeposits(ctx.db, [toListRow(data as Record<string, unknown>)]))[0] })
}

/** Промяна на дати и/или имот на задържана или потвърдена резервация. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseReservationUpdateBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  // RLS пази от чужди резервации
  const { data: cur, error: ce } = await ctx.db.from('reservations')
    .select('id, status, property_id, check_in_date, check_out_date, has_pet, paid_amount, total_amount, adults, children')
    .eq('id', id).maybeSingle()
  if (ce) return NextResponse.json({ error: ce.message }, { status: 500 })
  if (!cur) return NextResponse.json({ error: 'Резервацията не е намерена' }, { status: 404 })
  if (cur.status !== 'hold' && cur.status !== 'confirmed') {
    return NextResponse.json({ error: 'Само задържани или потвърдени резервации могат да се променят' }, { status: 409 })
  }
  if (!cur.property_id) return NextResponse.json({ error: 'Резервацията няма имот' }, { status: 409 })

  const oldIn = day(cur.check_in_date)
  const oldOut = cur.check_out_date ? day(cur.check_out_date) : addDays(oldIn, 1)
  const newIn = b.checkIn ?? oldIn
  const newOut = b.checkOut ?? oldOut
  const newProp = b.propertyId ?? String(cur.property_id)

  if (cur.status === 'hold' && b.checkIn && newIn < todayInSofia()) {
    return NextResponse.json({ error: 'Задържане за минала дата не е позволено' }, { status: 400 })
  }
  const finalTotal = b.totalAmount ?? (cur.total_amount != null ? Number(cur.total_amount) : null)
  const finalPaid = b.paidAmount ?? (cur.paid_amount != null ? Number(cur.paid_amount) : null)
  if (finalTotal != null && finalPaid != null && finalPaid > finalTotal) {
    return NextResponse.json({ error: 'Платеното не може да е повече от общата сума' }, { status: 400 })
  }

  if (newProp !== cur.property_id || b.hasPet === true) {
    // собственост на наемателя + активен имот; RLS и изричен tenant_id
    const { data: target } = await ctx.db.from('properties').select('id, pets_allowed')
      .eq('id', newProp).eq('tenant_id', ctx.tenantId).eq('active', true).maybeSingle()
    if (!target) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })
    if ((b.hasPet ?? cur.has_pet === true) && target.pets_allowed !== true) {
      return NextResponse.json({ error: 'Този имот не приема домашни любимци' }, { status: 400 })
    }
  }

  try {
    const clash = await clashFor(ctx.db, newProp, newIn, newOut, id)
    if (clash) return NextResponse.json({ error: clashText(clash) }, { status: 409 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при проверка на заетостта' }, { status: 500 })
  }

  const patch: Record<string, unknown> = { property_id: newProp, check_in_date: newIn, check_out_date: newOut }
  if (b.totalAmount != null) patch.total_amount = b.totalAmount
  if (b.guestName != null) patch.guest_name = b.guestName
  if (b.guestPhone != null) patch.guest_phone = b.guestPhone
  if (b.adults != null || b.children != null) {
    const a = b.adults ?? Number(cur.adults ?? 1)
    const c = b.children ?? Number(cur.children ?? 0)
    patch.adults = a; patch.children = c; patch.guests_count = a + c
  }
  if (b.cot != null) patch.cot = b.cot
  if (b.hasPet != null) patch.has_pet = b.hasPet
  if (b.extraTowels != null) patch.extra_towels = b.extraTowels
  if (b.extraSheets != null) patch.extra_sheets = b.extraSheets
  if (b.cleanerNote != null) patch.cleaner_note = b.cleanerNote.trim() || null
  // Резервация от група: капарото е общо и живее в групата, не в самата резервация.
  let groupId: string | null = null
  if (b.depositAmount !== undefined || b.holdUntil != null) {
    const { data: g } = await ctx.db.from('reservations').select('group_id').eq('id', id).maybeSingle()
    groupId = (g as { group_id?: string | null } | null)?.group_id ?? null
  }
  if (b.depositAmount !== undefined && !groupId) patch.deposit_amount = b.depositAmount
  if (b.paidAmount != null) patch.paid_amount = b.paidAmount
  if (b.discountAmount !== undefined) patch.discount_amount = b.discountAmount
  if (b.holdUntil != null) {
    if (cur.status !== 'hold') return NextResponse.json({ error: 'Срок има само задържана резервация' }, { status: 400 })
    if (b.holdUntil < todayInSofia()) return NextResponse.json({ error: 'Срокът не може да е в миналото' }, { status: 400 })
    patch.hold_expires_at = endOfDaySofia(b.holdUntil)
    patch.hold_reminder_stage = 0
  }
  // Условието по статус и стари стойности не позволява презаписване, ако междувременно е променена
  const { data: upd, error } = await ctx.db.from('reservations').update(patch).eq('id', id)
    .in('status', ['hold', 'confirmed']).eq('property_id', cur.property_id).eq('check_in_date', cur.check_in_date)
    .select('id')
  if (error?.code === '23P01') return NextResponse.json({ error: 'Датите са заети от друга резервация' }, { status: 409 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!upd?.length) return NextResponse.json({ error: 'Резервацията е променена междувременно. Презареди и опитай пак' }, { status: 409 })

  // Втора проверка след записа: ако друга заявка е заела датите между проверката и записа, връщаме старото.
  // Не е атомарно в базата (няма ограничение там), но стеснява състезанието.
  try {
    const late = await clashFor(ctx.db, newProp, newIn, newOut, id)
    if (late) {
      await ctx.db.from('reservations').update({ property_id: cur.property_id, check_in_date: cur.check_in_date, check_out_date: cur.check_out_date })
        .eq('id', id)
      return NextResponse.json({ error: clashText(late) }, { status: 409 })
    }
  } catch { /* записът е валиден; проверката по крон ще вдигне предупреждение при двойна резервация */ }

  // Капарото на група е общо: пази се в групата, затова го сменяме и там (ако миграция 035 липсва, пропускаме тихо).
  if (groupId && b.depositAmount !== undefined) {
    await ctx.db.from('reservation_groups').update({ deposit_amount: b.depositAmount }).eq('id', groupId)
  }
  // Срокът на задържане важи за целия групов оферт: същият срок и за другите задържани апартаменти.
  if (groupId && b.holdUntil != null) {
    await ctx.db.from('reservations').update({ hold_expires_at: endOfDaySofia(b.holdUntil), hold_reminder_stage: 0 })
      .eq('group_id', groupId).eq('status', 'hold')
  }

  return NextResponse.json({ ok: true, propertyId: newProp, checkIn: newIn, checkOut: newOut })
}
