import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { parseSplitExpenseBody, splitEqualCents, splitNote } from '@/lib/hub/expense-split'

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseSplitExpenseBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  const { data: owned, error: propError } = await ctx.db.from('properties').select('id')
    .eq('tenant_id', ctx.tenantId).in('id', b.propertyIds)
  if (propError) return NextResponse.json({ error: propError.message }, { status: 500 })
  if ((owned ?? []).length !== b.propertyIds.length) return NextResponse.json({ error: 'Някои имоти не са намерени' }, { status: 404 })

  const totalCents = Math.round(b.totalAmount * 100)
  const parts = splitEqualCents(totalCents, b.propertyIds.length)
  if (parts.length !== b.propertyIds.length) return NextResponse.json({ error: 'Сумата не може да се раздели' }, { status: 400 })
  const note = splitNote(b.note, totalCents, b.propertyIds.length)

  // един insert = атомарно: или всички редове, или нито един
  const rows = b.propertyIds.map((propertyId, i) => ({
    tenant_id: ctx.tenantId, property_id: propertyId, expense_date: b.date,
    category: b.category, amount: parts[i] / 100, note,
  }))
  const { error } = await ctx.db.from('property_expenses').insert(rows)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ created: rows.length }, { status: 201 })
}
