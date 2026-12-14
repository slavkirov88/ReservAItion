import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parsePropertyCardBody, toDbColumns } from '@/lib/hub/property-card-body'
import { todayInSofia } from '@/lib/hub/dates'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parsePropertyCardBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const cols = toDbColumns(parsed.value)
  // Избран собственик от CRM-а: трябва да е от същия наемател; името се копира в старото текстово поле.
  type Picked = { id: string; name: string; stage: string; notes: unknown }
  let picked = null as Picked | null
  if (parsed.value.ownerId) {
    const { data: o, error: oe } = await ctx.db.from('owners').select('id, name, stage, notes').eq('id', parsed.value.ownerId).eq('tenant_id', ctx.tenantId).maybeSingle()
    if (oe) return NextResponse.json({ error: oe.message }, { status: 500 })
    if (!o) return NextResponse.json({ error: 'Собственикът не е намерен' }, { status: 404 })
    picked = o as Picked
    cols.owner_name = picked.name
  }

  const { data, error } = await ctx.db.from('properties')
    .update(cols)
    .eq('id', id).eq('tenant_id', ctx.tenantId)
    .select('id, name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data || data.length === 0) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  // Който има управляван имот при нас, е подписал: маркираме го сами и оставяме бележка.
  if (picked && picked.stage !== 'signed') {
    const notes = Array.isArray(picked.notes) ? picked.notes : []
    await ctx.db.from('owners').update({
      stage: 'signed', stage_changed_at: new Date().toISOString(),
      notes: [{ at: todayInSofia(), text: `Избран за собственик на ${String((data[0] as { name?: string }).name ?? 'имот')}. Етапът е сменен на Подписал.` }, ...notes],
    }).eq('id', picked.id).eq('tenant_id', ctx.tenantId)
  }
  return NextResponse.json({ ok: true })
}
