import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { addDays, nightsBetween, todayInSofia } from '@/lib/hub/dates'
import { findClash } from '@/lib/hub/conflicts'
import { depositMessage, holdExpiresAt } from '@/lib/hub/holds'
import { paymentCodeOf } from '@/lib/hub/payment-code'
import { depositAccountKey, pickDepositAccount } from '@/lib/hub/bank-account'
import { loadOccupancy } from '@/lib/hub/occupancy-store'
import { parseReservationBody } from '@/lib/hub/reservation-body'
import { reservationUrl } from '@/lib/app-url'
import { sendTelegram } from '@/lib/lead-notify'
import { linkGuest } from '@/lib/crm/guest-link'

/** Кодът за плащане, зададен ръчно на имота. Липсваща колона (миграция 035 не е пусната) = няма код. */
async function ownCode(db: { from: (t: string) => any }, propertyId: string): Promise<string | null> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data } = await db.from('properties').select('payment_code').eq('id', propertyId).maybeSingle()
  return (data?.payment_code as string | null | undefined) ?? null
}

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseReservationBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  const { data: property } = await ctx.db.from('properties').select('id, name, pets_allowed, deposit_account').eq('id', b.propertyId).single()
  if (!property) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })
  if (b.hasPet && property.pets_allowed !== true) {
    return NextResponse.json({ error: 'Този имот не приема домашни любимци' }, { status: 400 })
  }

  // Същата заетост като в iCal каналите. loadOccupancy сам гледа 400 дни назад по check_in_date (максималният престой е 365 нощи)
  // спрямо `from`, затова from = checkIn - 1 хваща и по-ранно започнал престой, който още застъпва новия.
  let clash
  try {
    clash = findClash(await loadOccupancy(ctx.db, property.id, addDays(b.checkIn, -1)), { start: b.checkIn, end: b.checkOut })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при проверка на заетостта' }, { status: 500 })
  }
  if (clash) return NextResponse.json({ error: `Датите се застъпват с: ${clash.source} (${clash.label}) ${clash.start} до ${clash.end}` }, { status: 409 })

  const isHold = b.mode === 'hold'
  // hold изисква hold_expires_at (constraint reservations_hold_needs_expiry); confirmed - null.
  const expires = isHold ? holdExpiresAt(new Date()) : null
  const guestId = await linkGuest(ctx.db, ctx.tenantId, { name: b.guestName, phone: b.guestPhone })
  const { data: res, error } = await ctx.db.from('reservations').insert({
    tenant_id: ctx.tenantId, property_id: property.id,
    guest_name: b.guestName, guest_phone: b.guestPhone,
    ...(guestId ? { guest_id: guestId } : {}),
    check_in_date: b.checkIn, check_out_date: b.checkOut,
    status: isHold ? 'hold' : 'confirmed', channel: 'manual',
    adults: b.adults, children: b.children, guests_count: b.adults + b.children,
    cot: b.cot, extra_towels: b.extraTowels, extra_sheets: b.extraSheets, cleaner_note: b.cleanerNote || null,
    deposit_amount: b.depositAmount ?? null, hold_expires_at: expires,
    total_amount: b.totalAmount ?? null, paid_amount: b.paidAmount ?? null,
    has_pet: b.hasPet, discount_amount: b.discountAmount ?? null,
  }).select('id').single()
  if (error?.code === '23P01') return NextResponse.json({ error: 'Датите току-що бяха заети от друга резервация. Избери други дати.' }, { status: 409 })
  if (error || !res) return NextResponse.json({ error: error?.message ?? 'Неуспешен запис' }, { status: 500 })

  // Сметката зависи от имота: основната или втората (Профил).
  const account = pickDepositAccount(ctx.tenant, depositAccountKey(property.deposit_account))
  const message = isHold && expires
    ? depositMessage({
        guestName: b.guestName, property: property.name, checkIn: b.checkIn, checkOut: b.checkOut,
        amount: b.depositAmount ?? null, iban: account.iban, bankName: account.bankName,
        company: account.company, expiresAt: expires, code: paymentCodeOf(String(property.name), await ownCode(ctx.db, property.id)),
      })
    : null

  const near = nightsBetween(todayInSofia(), b.checkIn) <= 14
  try {
    await sendTelegram(isHold ? 'Задържана резервация (48 ч)' : 'Нова потвърдена резервация', {
      Имот: String(property.name), Гост: b.guestName, Дати: `${b.checkIn} до ${b.checkOut}`,
      ...(near ? { Действие: 'Дати наближават: натисни „Import now" в Booking и „Refresh" в Airbnb за този имот.' } : {}),
    }, { url: reservationUrl(res.id), label: 'Отвори резервацията' })
  } catch { /* известието не бива да проваля вече записаната резервация */ }
  return NextResponse.json({ id: res.id, message }, { status: 201 })
}
