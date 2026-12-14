import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { todayInSofia } from '@/lib/hub/dates'
import { ownerColumns, parseOwnerPatch } from '@/lib/crm/owner-body'

type Note = { at: string; text: string }

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data: owner, error } = await ctx.db.from('owners')
    .select('id, name, phone, email, company, eik, stage, source, property_type, location, properties_count, notes, stage_changed_at, created_at')
    .eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!owner) return NextResponse.json({ error: 'Собственикът не е намерен' }, { status: 404 })
  const { data: props } = await ctx.db.from('properties').select('id, name').eq('tenant_id', ctx.tenantId).eq('owner_id', id)
  const { data: contracts } = await ctx.db.from('owner_contracts')
    .select('id, kind, date_from, date_to, note').eq('tenant_id', ctx.tenantId).eq('owner_id', id).order('created_at', { ascending: false })
  return NextResponse.json({ owner, properties: props ?? [], contracts: contracts ?? [] })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseOwnerPatch(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const cols = ownerColumns(parsed.value, new Date().toISOString())
  if (parsed.value.addNote) {
    const { data: cur, error } = await ctx.db.from('owners').select('notes').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (!cur) return NextResponse.json({ error: 'Собственикът не е намерен' }, { status: 404 })
    const notes = (Array.isArray(cur.notes) ? cur.notes : []) as Note[]
    cols.notes = [{ at: todayInSofia(), text: parsed.value.addNote }, ...notes]
  }
  const { data, error } = await ctx.db.from('owners').update(cols).eq('id', id).eq('tenant_id', ctx.tenantId).select('id').maybeSingle()
  if (error?.code === '23505') return NextResponse.json({ error: 'Друг собственик вече има този телефон' }, { status: 409 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Собственикът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}

/** Изтриване на ръка. Имотите остават (връзката към собственика се маха), договорите му се трият с него. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('owners').delete().eq('id', id).eq('tenant_id', ctx.tenantId).select('id').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Собственикът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
