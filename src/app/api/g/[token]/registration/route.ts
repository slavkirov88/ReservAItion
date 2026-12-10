import { NextResponse } from 'next/server'
import { serviceDb } from '@/lib/hub/db'
import { todayInSofia } from '@/lib/hub/dates'
import { parseEstiSubmission, personToRow } from '@/lib/hub/esti-guest'
import { loadGuestStay, stayColumn, stayTable } from '@/lib/hub/guest-stay'
import { reservationUrl } from '@/lib/app-url'
import { sendTelegram } from '@/lib/lead-notify'

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

// Публично: токенът е единственото удостоверяване. Пише само регистрацията на този престой.
const MAX_BODY = 20_000

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const db = serviceDb()
  const stay = await loadGuestStay(db, token)
  if (!stay) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (stay.status !== 'confirmed' || todayInSofia() > stay.checkOut) return NextResponse.json({ error: 'inactive' }, { status: 409 })

  const { data: prop } = await db.from('properties').select('name, esti_enabled').eq('id', stay.propertyId).eq('tenant_id', stay.tenantId).maybeSingle()
  if (prop?.esti_enabled !== true) return NextResponse.json({ error: 'not_needed' }, { status: 409 })

  const raw = await req.text()
  if (raw.length > MAX_BODY) return NextResponse.json({ error: 'too_large' }, { status: 413 })
  let body: unknown
  try { body = JSON.parse(raw) } catch { return NextResponse.json({ error: 'invalid' }, { status: 400 }) }
  const parsed = parseEstiSubmission(body)
  if (!parsed.ok) return NextResponse.json({ error: 'invalid', errors: parsed.errors }, { status: 400 })

  const col = stayColumn(stay.kind)
  const { data: existing, error: exErr } = await db.from('esti_guests').select('id, exported_at').eq(col, stay.id).eq('tenant_id', stay.tenantId)
  if (exErr) return NextResponse.json({ error: 'server' }, { status: 500 })
  // След подаване в ЕСТИ гостът не може да променя; промените минават през домакина.
  if ((existing ?? []).some(r => r.exported_at != null)) return NextResponse.json({ error: 'locked' }, { status: 409 })

  if ((existing ?? []).length > 0) {
    const { error } = await db.from('esti_guests').delete().eq(col, stay.id).eq('tenant_id', stay.tenantId).is('exported_at', null)
    if (error) return NextResponse.json({ error: 'server' }, { status: 500 })
  }
  const rows = parsed.persons.map((p, i) => ({ ...personToRow(p, i), tenant_id: stay.tenantId, property_id: stay.propertyId, [col]: stay.id }))
  const { error: insErr } = await db.from('esti_guests').insert(rows)
  if (insErr) return NextResponse.json({ error: 'server' }, { status: 500 })

  const { error: upErr } = await db.from(stayTable(stay.kind)).update({ esti_submitted_at: new Date().toISOString() }).eq('id', stay.id).eq('tenant_id', stay.tenantId)
  if (upErr) return NextResponse.json({ error: 'server' }, { status: 500 })

  // Известие до Slav: само имена и брой, без документи.
  const first = stay.estiSubmittedAt == null
  const sent = await sendTelegram(first ? 'ЕСТИ регистрацията е попълнена' : 'ЕСТИ регистрацията е променена', {
    Имот: String(prop?.name ?? 'имот'),
    Дати: `${dmy(stay.checkIn)} до ${dmy(stay.checkOut)}`,
    Гости: parsed.persons.map(p => `${p.firstName} ${p.lastName}`).join(', '),
    Брой: stay.expected != null && parsed.persons.length < stay.expected ? `${parsed.persons.length} от ${stay.expected}` : String(parsed.persons.length),
  }, stay.kind === 'reservation' ? { url: reservationUrl(stay.id), label: 'Отвори резервацията' } : undefined)
  if (!sent) console.error('[esti] registration notice not delivered', stay.id)
  return NextResponse.json({ ok: true })
}
