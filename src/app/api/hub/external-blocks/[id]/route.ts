import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parseGuestInfoBody } from '@/lib/hub/hub-bodies'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseGuestInfoBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  // Сливаме с текущия guest_info, за да не изтрием други ключове.
  const { data: current, error: readError } = await ctx.db.from('external_blocks').select('id, guest_info').eq('id', id).maybeSingle()
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 })
  if (!current) return NextResponse.json({ error: 'Блокът не е намерен' }, { status: 404 })

  const merged = { ...((current.guest_info as Record<string, unknown> | null) ?? {}), ...parsed.value }
  const { data, error } = await ctx.db.from('external_blocks').update({ guest_info: merged }).eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Блокът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
