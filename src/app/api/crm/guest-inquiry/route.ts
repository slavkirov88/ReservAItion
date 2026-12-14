import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { serviceDb } from '@/lib/hub/db'
import { appUrl } from '@/lib/app-url'
import { sendTelegram } from '@/lib/lead-notify'
import { normalizePhone } from '@/lib/crm/phone'
import { parseInquiry } from '@/lib/crm/inquiry'

/**
 * Ново запитване за настаняване (от Apps Script на таблицата). Само със таен ключ в заглавие.
 * Нужни променливи: CRM_INQUIRY_SECRET и CRM_TENANT_ID. Няма създаване на резервация.
 */
function secretOk(got: string | null): boolean {
  const want = process.env.CRM_INQUIRY_SECRET
  if (!want || !got) return false
  const a = Buffer.from(got), b = Buffer.from(want)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  if (!secretOk(request.headers.get('x-crm-secret'))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const tenantId = process.env.CRM_TENANT_ID
  if (!tenantId) return NextResponse.json({ error: 'Липсва CRM_TENANT_ID' }, { status: 500 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseInquiry(raw)
  // Спамът се приема тихо, за да не се опитва скриптът отново.
  if (!parsed.ok) return NextResponse.json(parsed.spam ? { ok: true, skipped: 'spam' } : { error: parsed.error }, { status: parsed.spam ? 200 : 400 })
  const q = parsed.value

  const db = serviceDb()
  const phoneNorm = normalizePhone(q.phone)
  let guestId: string | null = null
  {
    const found = phoneNorm
      ? await db.from('guests').select('id').eq('tenant_id', tenantId).eq('phone_norm', phoneNorm).maybeSingle()
      : await db.from('guests').select('id').eq('tenant_id', tenantId).is('phone_norm', null).eq('email', q.email).maybeSingle()
    if (found.error) return NextResponse.json({ error: found.error.message }, { status: 500 })
    guestId = (found.data as { id: string } | null)?.id ?? null
  }
  let isNew = false
  if (!guestId) {
    const ins = await db.from('guests').insert({
      tenant_id: tenantId, name: q.name, phone: q.phone, phone_norm: phoneNorm, email: q.email, source: 'site', stage: 'inquiry',
    }).select('id').single()
    if (ins.error?.code === '23505' && phoneNorm) {
      const again = await db.from('guests').select('id').eq('tenant_id', tenantId).eq('phone_norm', phoneNorm).maybeSingle()
      guestId = (again.data as { id: string } | null)?.id ?? null
    } else if (ins.error) return NextResponse.json({ error: ins.error.message }, { status: 500 })
    else { guestId = (ins.data as { id: string }).id; isNew = true }
  }
  if (!guestId) return NextResponse.json({ error: 'Гостът не е намерен' }, { status: 500 })

  const at = q.receivedAt && !Number.isNaN(Date.parse(q.receivedAt)) ? new Date(q.receivedAt).toISOString() : new Date().toISOString()
  const { error } = await db.from('guest_inquiries').insert({
    tenant_id: tenantId, guest_id: guestId, received_at: at, place: q.place, check_in: q.checkIn, check_out: q.checkOut,
    guests_count: q.guests, message: q.message, source: 'site', external_id: q.externalId,
  })
  if (error?.code === '23505') return NextResponse.json({ ok: true, duplicate: true })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  try {
    await sendTelegram(isNew ? 'Ново запитване (нов гост)' : 'Ново запитване (познат гост)', {
      Име: q.name || 'без име', Телефон: q.phone, Имейл: q.email, Място: q.place,
      Дати: q.checkIn && q.checkOut ? `${q.checkIn} до ${q.checkOut}` : '', Гости: q.guests ? String(q.guests) : '',
      Съобщение: q.message.slice(0, 300),
    }, { url: appUrl(`/properties/guests/${guestId}`), label: 'Отвори досието' })
  } catch { /* известието не бива да проваля записаното запитване */ }
  return NextResponse.json({ ok: true, guestId, isNew }, { status: 201 })
}
