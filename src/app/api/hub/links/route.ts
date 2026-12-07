import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parseLinkBody } from '@/lib/hub/hub-bodies'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await ctx.db.from('hub_links').select('id, token, kind, label, property_ids, group_label').order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ links: data })
}

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseLinkBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  // Всички посочени имоти трябва да са на този наемател (сесиен клиент, RLS).
  // Празен списък без група означава „всички имоти".
  const ids = [...new Set(b.propertyIds)]
  if (ids.length) {
    const { data: owned, error: propError } = await ctx.db.from('properties').select('id').in('id', ids)
    if (propError) return NextResponse.json({ error: propError.message }, { status: 500 })
    if ((owned?.length ?? 0) !== ids.length) return NextResponse.json({ error: 'Невалиден списък с имоти' }, { status: 400 })
  }

  const { data, error } = await ctx.db.from('hub_links').insert({
    tenant_id: ctx.tenantId, kind: b.kind, label: b.label, property_ids: ids, group_label: b.groupLabel ?? null,
  }).select('id, token').single()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Неуспешен запис' }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function DELETE(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id')
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('hub_links').delete().eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
