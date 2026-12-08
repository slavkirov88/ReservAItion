import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parseBlockPatchBody } from '@/lib/hub/hub-bodies'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseBlockPatchBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  // Сливаме с текущия guest_info, за да не изтрием други ключове; сумите се пипат само ако са подадени.
  const { data: current, error: readError } = await ctx.db.from('external_blocks').select('id, guest_info, total_amount, paid_amount').eq('id', id).maybeSingle()
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 })
  if (!current) return NextResponse.json({ error: 'Блокът не е намерен' }, { status: 404 })

  const update: Record<string, unknown> = {}
  if (b.guestInfo) update.guest_info = { ...((current.guest_info as Record<string, unknown> | null) ?? {}), ...b.guestInfo }
  if (b.totalAmount !== undefined) update.total_amount = b.totalAmount
  if (b.paidAmount !== undefined) update.paid_amount = b.paidAmount

  const total = b.totalAmount !== undefined ? b.totalAmount : (current.total_amount as number | null)
  const paid = b.paidAmount !== undefined ? b.paidAmount : (current.paid_amount as number | null)
  if (total != null && paid != null && Number(paid) > Number(total)) {
    return NextResponse.json({ error: 'Платеното не може да е повече от общата сума' }, { status: 400 })
  }

  const { data, error } = await ctx.db.from('external_blocks').update(update).eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Блокът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
