import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parseCleaningTaskBody } from '@/lib/hub/hub-bodies'

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseCleaningTaskBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  // Сесиен клиент (RLS): имотът трябва да е на този наемател.
  const { data: property, error: propError } = await ctx.db.from('properties').select('id').eq('id', b.propertyId).maybeSingle()
  if (propError) return NextResponse.json({ error: propError.message }, { status: 500 })
  if (!property) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  const { data, error } = await ctx.db.from('cleaning_tasks').insert({
    tenant_id: ctx.tenantId, property_id: b.propertyId, task_date: b.date,
    task_time: b.time ?? null, note: b.note,
  }).select('id').single()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Неуспешен запис' }, { status: 500 })
  return NextResponse.json({ id: data.id }, { status: 201 })
}

export async function DELETE(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id')
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('cleaning_tasks').delete().eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
