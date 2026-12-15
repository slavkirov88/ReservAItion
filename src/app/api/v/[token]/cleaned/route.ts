import { NextResponse } from 'next/server'
import { serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { todayInSofia } from '@/lib/hub/dates'
import { isValidToken } from '@/lib/hub/cleaner-view'
import { sendTelegram } from '@/lib/lead-notify'
import { appUrl } from '@/lib/app-url'

// Публично: токенът на линка за чистачка е единственото удостоверяване.
// Чистачката казва, че имотът е изчистен след гостите; работи само за имоти на линка, в деня на напускане или по-късно.
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!isValidToken(token)) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const raw = await request.json().catch(() => null) as { stayId?: unknown } | null
  const stayId = raw?.stayId
  if (typeof stayId !== 'string' || !isUuid(stayId)) return NextResponse.json({ error: 'bad_request' }, { status: 400 })

  const db = serviceDb()
  const { data: link } = await db.from('hub_links').select('tenant_id, kind, property_ids, group_label').eq('token', token).maybeSingle()
  if (!link || link.kind !== 'cleaner') return NextResponse.json({ error: 'not_found' }, { status: 404 })

  // Имотите на линка (както на страницата), винаги в рамките на наемателя.
  let q = db.from('properties').select('id, name').eq('tenant_id', link.tenant_id).eq('active', true)
  if (link.property_ids?.length) q = q.in('id', link.property_ids)
  else if (link.group_label) q = q.eq('group_label', link.group_label)
  const { data: props } = await q
  const names = new Map((props ?? []).map(p => [String(p.id), String(p.name)]))

  const today = todayInSofia()
  type Found = { table: 'reservations' | 'external_blocks'; propertyId: string; end: string; cleanedAt: string | null }
  let found = null as Found | null
  const { data: r } = await db.from('reservations').select('property_id, check_out_date, status, cleaned_at').eq('id', stayId).eq('tenant_id', link.tenant_id).maybeSingle()
  if (r && r.status === 'confirmed') found = { table: 'reservations', propertyId: String(r.property_id), end: String(r.check_out_date).slice(0, 10), cleanedAt: r.cleaned_at ?? null }
  if (!found) {
    const { data: b } = await db.from('external_blocks').select('property_id, end_date, removed_at, cleaned_at').eq('id', stayId).eq('tenant_id', link.tenant_id).maybeSingle()
    if (b && !b.removed_at) found = { table: 'external_blocks', propertyId: String(b.property_id), end: String(b.end_date).slice(0, 10), cleanedAt: b.cleaned_at ?? null }
  }
  if (!found || !names.has(found.propertyId)) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (found.end > today) return NextResponse.json({ error: 'not_yet' }, { status: 409 })
  if (found.cleanedAt) return NextResponse.json({ ok: true, cleanedAt: found.cleanedAt })

  const cleanedAt = new Date().toISOString()
  const { error } = await db.from(found.table).update({ cleaned_at: cleanedAt }).eq('id', stayId).eq('tenant_id', link.tenant_id)
  if (error) {
    const missing = error.message.includes('cleaned_at')
    return NextResponse.json({ error: missing ? 'migration' : 'server' }, { status: 500 })
  }

  const sent = await sendTelegram('Имотът е изчистен', {
    Имот: names.get(found.propertyId) ?? 'имот',
    Готов: 'може да се настаняват гости',
  }, { url: appUrl('/properties'), label: 'Отвори Днес' })
  if (!sent) console.error('[cleaned] notice not delivered', stayId)
  return NextResponse.json({ ok: true, cleanedAt })
}
