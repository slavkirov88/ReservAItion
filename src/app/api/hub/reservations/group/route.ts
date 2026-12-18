import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { addDays, nightsBetween, todayInSofia } from '@/lib/hub/dates'
import { findClash } from '@/lib/hub/conflicts'
import { groupDepositMessage, holdExpiresAt } from '@/lib/hub/holds'
import { depositAccountKey, pickDepositAccount } from '@/lib/hub/bank-account'
import { loadOccupancy } from '@/lib/hub/occupancy-store'
import { parseGroupBody } from '@/lib/hub/group-body'
import { joinCodes, paymentCodeOf } from '@/lib/hub/payment-code'
import { newGuestToken } from '@/lib/hub/guest-token'
import { appUrl, reservationUrl } from '@/lib/app-url'
import { sendTelegram } from '@/lib/lead-notify'
import { linkGuest } from '@/lib/crm/guest-link'

/**
 * Няколко апартамента за един платец: всеки е своя резервация (календар, чистене и отчети не се променят),
 * а групата им дава общ линк /p/[token] с общата сума, капарото и банковата сметка.
 */
export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseGroupBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  const ids = b.items.map(i => i.propertyId)
  const { data: props } = await ctx.db.from('properties').select('id, name, pets_allowed, deposit_account').in('id', ids)
  const byId = new Map((props ?? []).map(p => [String(p.id), p]))
  if (ids.some(id => !byId.has(id))) return NextResponse.json({ error: 'Някой от имотите не е намерен' }, { status: 404 })
  for (const it of b.items) {
    const p = byId.get(it.propertyId)!
    if (it.hasPet && p.pets_allowed !== true) return NextResponse.json({ error: `${p.name} не приема домашни любимци` }, { status: 400 })
  }
  const accountKeys = new Set(ids.map(id => depositAccountKey(byId.get(id)!.deposit_account)))
  if (accountKeys.size > 1) {
    return NextResponse.json({ error: 'Апартаментите са към различни банкови сметки. Направи им отделни резервации.' }, { status: 400 })
  }
  const accountKey = [...accountKeys][0]

  // Всички дати се проверяват преди да се запише каквото и да е.
  for (const it of b.items) {
    const p = byId.get(it.propertyId)!
    try {
      const clash = findClash(await loadOccupancy(ctx.db, it.propertyId, addDays(b.checkIn, -1)), { start: b.checkIn, end: b.checkOut })
      if (clash) return NextResponse.json({ error: `${p.name}: датите се застъпват с ${clash.source} (${clash.label}) ${clash.start} до ${clash.end}` }, { status: 409 })
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при проверка на заетостта' }, { status: 500 })
    }
  }

  // Код за плащане: зададеният на имота или номерът от името.
  const { data: codeRows, error: codeErr } = await ctx.db.from('properties').select('id, payment_code').in('id', ids)
  const own = new Map<string, string | null>(codeErr ? [] : (codeRows ?? []).map(r => [String(r.id), (r.payment_code as string | null) ?? null]))
  const codes = b.items.map(i => paymentCodeOf(String(byId.get(i.propertyId)!.name), own.get(i.propertyId)))
  const code = joinCodes(codes)

  const isHold = b.mode === 'hold'
  const expires = isHold ? holdExpiresAt(new Date()) : null
  const guestId = await linkGuest(ctx.db, ctx.tenantId, { name: b.guestName, phone: b.guestPhone })
  const token = newGuestToken()

  const { data: group, error: gErr } = await ctx.db.from('reservation_groups').insert({
    tenant_id: ctx.tenantId, token, guest_name: b.guestName, deposit_amount: b.depositAmount ?? null,
    deposit_account: accountKey, payment_code: code,
  }).select('id').single()
  if (gErr || !group) {
    const missing = /reservation_groups|group_id/.test(gErr?.message ?? '')
    return NextResponse.json({ error: missing ? 'Първо пусни миграция 035 в Supabase.' : (gErr?.message ?? 'Неуспешен запис') }, { status: 500 })
  }

  const rows = b.items.map(it => ({
    tenant_id: ctx.tenantId, property_id: it.propertyId, group_id: group.id,
    guest_name: b.guestName, guest_phone: b.guestPhone,
    ...(guestId ? { guest_id: guestId } : {}),
    check_in_date: b.checkIn, check_out_date: b.checkOut,
    status: isHold ? 'hold' : 'confirmed', channel: 'manual',
    adults: it.adults, children: it.children, guests_count: it.adults + it.children,
    cot: it.cot, extra_towels: it.extraTowels, extra_sheets: it.extraSheets, cleaner_note: it.cleanerNote || b.cleanerNote || null,
    deposit_amount: null, hold_expires_at: expires,
    total_amount: it.totalAmount ?? null, paid_amount: null,
    has_pet: it.hasPet, discount_amount: it.discountAmount ?? null,
  }))
  const { data: created, error: rErr } = await ctx.db.from('reservations').insert(rows).select('id, property_id')
  if (rErr || !created) {
    // Връщаме всичко: или се записват всички апартаменти, или никой.
    await ctx.db.from('reservations').delete().eq('group_id', group.id)
    await ctx.db.from('reservation_groups').delete().eq('id', group.id)
    if (rErr?.code === '23P01') return NextResponse.json({ error: 'Датите току-що бяха заети от друга резервация. Избери други дати.' }, { status: 409 })
    return NextResponse.json({ error: rErr?.message ?? 'Неуспешен запис' }, { status: 500 })
  }

  const account = pickDepositAccount(ctx.tenant, accountKey)
  const link = appUrl(`/p/${token}`)
  const message = isHold && expires
    ? groupDepositMessage({
        guestName: b.guestName, deposit: b.depositAmount ?? null, expiresAt: expires,
        iban: account.iban, bankName: account.bankName, company: account.company,
        items: b.items.map((it, i) => ({
          property: String(byId.get(it.propertyId)!.name), code: codes[i], checkIn: b.checkIn, checkOut: b.checkOut, total: it.totalAmount ?? null,
        })),
      })
    : null

  const near = nightsBetween(todayInSofia(), b.checkIn) <= 14
  try {
    await sendTelegram(isHold ? `Задържана група: ${b.items.length} апартамента (48 ч)` : `Потвърдена група: ${b.items.length} апартамента`, {
      Имоти: b.items.map(i => String(byId.get(i.propertyId)!.name)).join(', '), Гост: b.guestName, Дати: `${b.checkIn} до ${b.checkOut}`,
      ...(near ? { Действие: 'Дати наближават: натисни „Import now" в Booking и „Refresh" в Airbnb за тези имоти.' } : {}),
    }, { url: reservationUrl(created[0].id as string), label: 'Отвори първата резервация' })
  } catch { /* известието не бива да проваля вече записаната група */ }

  return NextResponse.json({ id: group.id, token, link, message, reservationIds: created.map(r => r.id) }, { status: 201 })
}
