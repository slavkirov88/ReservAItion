import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { APPLIANCE_COLUMNS, MAX_APPLIANCES, applianceFromRow, parseApplianceBody } from '@/lib/hub/appliances'
import { translateTexts } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('property_appliances').select(APPLIANCE_COLUMNS).eq('property_id', id).order('position')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ items: (data ?? []).map(r => applianceFromRow(r as Record<string, unknown>)) })
}

/** Нов уред; името и инструкцията се превеждат на английски. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parseApplianceBody(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  const { data: prop } = await ctx.db.from('properties').select('id').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (!prop) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })
  const { data: existing } = await ctx.db.from('property_appliances').select('position').eq('property_id', id).order('position', { ascending: false })
  if ((existing ?? []).length >= MAX_APPLIANCES) return NextResponse.json({ error: `Най-много ${MAX_APPLIANCES} уреда` }, { status: 409 })

  let en = { name: '', instructions: '' }
  let warning: string | null = null
  try { en = await translateTexts({ name: p.value.name, instructions: p.value.instructions }, completeWithHaiku) } catch { warning = 'Уредът е запазен, но преводът не успя' }
  const { data, error } = await ctx.db.from('property_appliances').insert({
    tenant_id: ctx.tenantId, property_id: id, name: p.value.name, instructions: p.value.instructions,
    name_en: en.name, instructions_en: en.instructions, position: Number(existing?.[0]?.position ?? -1) + 1,
  }).select(APPLIANCE_COLUMNS).single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ item: applianceFromRow(data as Record<string, unknown>), warning })
}
