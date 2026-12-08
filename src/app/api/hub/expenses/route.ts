import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { isRealDate, parseExpenseBody } from '@/lib/hub/expense-body'

export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const url = new URL(request.url)
  const property = url.searchParams.get('property')
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')
  if (property && !isUuid(property)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  if (from && !isRealDate(from)) return NextResponse.json({ error: 'Невалидна дата "from" (YYYY-MM-DD)' }, { status: 400 })
  if (to && !isRealDate(to)) return NextResponse.json({ error: 'Невалидна дата "to" (YYYY-MM-DD)' }, { status: 400 })

  let q = ctx.db.from('property_expenses')
    .select('id, property_id, expense_date, category, amount, note, created_at')
    .eq('tenant_id', ctx.tenantId)
  if (property) q = q.eq('property_id', property)
  if (from) q = q.gte('expense_date', from)
  if (to) q = q.lt('expense_date', to)
  const { data, error } = await q.order('expense_date', { ascending: false }).order('created_at', { ascending: false }).limit(500)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const expenses = (data ?? []).map(r => ({
    id: r.id, propertyId: r.property_id, date: r.expense_date, category: r.category,
    amount: Number(r.amount), note: r.note ?? '', createdAt: r.created_at,
  }))
  return NextResponse.json({ expenses })
}

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseExpenseBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const b = parsed.value

  const { data: property, error: propError } = await ctx.db.from('properties').select('id')
    .eq('id', b.propertyId).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (propError) return NextResponse.json({ error: propError.message }, { status: 500 })
  if (!property) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  const { data, error } = await ctx.db.from('property_expenses').insert({
    tenant_id: ctx.tenantId, property_id: b.propertyId, expense_date: b.date,
    category: b.category, amount: b.amount, note: b.note,
  }).select('id').single()
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Неуспешен запис' }, { status: 500 })
  return NextResponse.json({ id: data.id }, { status: 201 })
}
