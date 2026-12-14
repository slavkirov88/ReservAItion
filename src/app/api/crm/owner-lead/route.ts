import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { serviceDb } from '@/lib/hub/db'
import { appUrl } from '@/lib/app-url'
import { todayInSofia } from '@/lib/hub/dates'
import { sendTelegram } from '@/lib/lead-notify'
import { normalizePhone } from '@/lib/crm/phone'
import { parseOwnerLead } from '@/lib/crm/owner-body'

/**
 * Нов собственик от формата на сайта (WPForms през WPCode) или от Meta. Само със таен ключ в заглавие.
 * Същите променливи като за запитванията: CRM_INQUIRY_SECRET и CRM_TENANT_ID.
 * Познат телефон: добавя бележка и НЕ променя етапа.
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
  const parsed = parseOwnerLead(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const l = parsed.value

  const db = serviceDb()
  const phoneNorm = normalizePhone(l.phone)
  const today = todayInSofia()
  const summary = [l.propertyType, l.location, l.propertiesCount ? `${l.propertiesCount} имота` : '', l.message].filter(Boolean).join(' · ')

  let existing = null as { id: string; notes: unknown } | null
  if (phoneNorm) {
    const f = await db.from('owners').select('id, notes').eq('tenant_id', tenantId).eq('phone_norm', phoneNorm).maybeSingle()
    if (f.error) return NextResponse.json({ error: f.error.message }, { status: 500 })
    existing = f.data as { id: string; notes: unknown } | null
  }
  let id: string, isNew = false
  if (existing) {
    id = existing.id
    const notes = Array.isArray(existing.notes) ? existing.notes : []
    const up = await db.from('owners').update({ notes: [{ at: today, text: `Ново запитване от ${l.source === 'meta' ? 'реклама' : 'сайта'}: ${summary || 'без детайли'}` }, ...notes] }).eq('id', id)
    if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 })
  } else {
    const ins = await db.from('owners').insert({
      tenant_id: tenantId, name: l.name || 'Без име', phone: l.phone, phone_norm: phoneNorm, email: l.email,
      property_type: l.propertyType, location: l.location, properties_count: l.propertiesCount ?? null,
      source: l.source, stage: 'new', notes: l.message ? [{ at: today, text: l.message }] : [],
    }).select('id').single()
    if (ins.error || !ins.data) return NextResponse.json({ error: ins.error?.message ?? 'Неуспешен запис' }, { status: 500 })
    id = (ins.data as { id: string }).id; isNew = true
  }

  try {
    await sendTelegram(isNew ? 'Нов собственик' : 'Познат собственик пише отново', {
      Име: l.name, Телефон: l.phone, Имейл: l.email, Имот: l.propertyType, Локация: l.location,
      Имоти: l.propertiesCount ? String(l.propertiesCount) : '', Съобщение: l.message.slice(0, 300),
    }, { url: appUrl(`/properties/owners/${id}`), label: 'Отвори досието' })
  } catch { /* известието не бива да проваля записания лийд */ }
  return NextResponse.json({ ok: true, id, isNew }, { status: isNew ? 201 : 200 })
}
