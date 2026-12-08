import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays } from './dates'
import { summarize, type FinanceInput, type FinanceSummary } from './finance'

// Само колони със суми, дати, статус и канал. НИКОГА guest_name, guest_phone, notes, guest_info.
export const RESERVATION_COLUMNS = 'property_id, status, check_in_date, check_out_date, total_amount, paid_amount'
export const BLOCK_COLUMNS = 'property_id, channel, start_date, end_date, total_amount, paid_amount, removed_at'
export const EXPENSE_COLUMNS = 'property_id, expense_date, category, amount'
// Само id и процент. НИКОГА owner_name или property_notes.
export const PROPERTY_FEE_COLUMNS = 'id, management_fee_pct'

/** Парите се показват само на линк за собственик; чистачката не вижда никакви суми. */
export function linkShowsMoney(kind: unknown): boolean {
  return kind === 'owner'
}

type Row = Record<string, unknown>
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v))

export function mapReservations(rows: Row[]): FinanceInput['reservations'] {
  return rows.map(r => ({
    propertyId: String(r.property_id), status: String(r.status),
    checkIn: String(r.check_in_date), checkOut: String(r.check_out_date),
    totalAmount: numOrNull(r.total_amount), paidAmount: numOrNull(r.paid_amount),
  }))
}
export function mapBlocks(rows: Row[]): FinanceInput['blocks'] {
  return rows.map(b => ({
    propertyId: String(b.property_id), channel: String(b.channel),
    startDate: String(b.start_date), endDate: String(b.end_date),
    totalAmount: numOrNull(b.total_amount), paidAmount: numOrNull(b.paid_amount),
    removed: b.removed_at != null,
  }))
}
export function mapExpenses(rows: Row[]): FinanceInput['expenses'] {
  return rows.map(e => ({
    propertyId: String(e.property_id), date: String(e.expense_date),
    category: String(e.category), amount: Number(e.amount),
  }))
}

export function mapFeePcts(rows: Row[]): Map<string, number | null> {
  return new Map(rows.map(r => [String(r.id), numOrNull(r.management_fee_pct)]))
}

/** Година и месец на днешната дата: [от, до) с изключителен край. */
export function ownerPeriods(today: string): { year: { from: string; to: string }; month: { from: string; to: string } } {
  const y = Number(today.slice(0, 4))
  const m = today.slice(5, 7)
  const monthFrom = `${y}-${m}-01`
  const nextMonth = Number(m) === 12 ? `${y + 1}-01-01` : `${y}-${String(Number(m) + 1).padStart(2, '0')}-01`
  return { year: { from: `${y}-01-01`, to: `${y + 1}-01-01` }, month: { from: monthFrom, to: nextMonth } }
}

const LOOKBACK_DAYS = 60

/**
 * Зарежда финансовите входове строго за наемателя на линка И неговите имоти.
 * Вика се само с id-та на имоти, вече филтрирани по tenant_id.
 */
export async function loadFinanceInput(
  db: SupabaseClient, tenantId: string, properties: { id: string; name: string; feePct?: number | null }[], from: string, to: string,
): Promise<FinanceInput> {
  const ids = properties.map(p => p.id)
  if (ids.length === 0) return { from, to, properties, reservations: [], blocks: [], expenses: [] }
  const lookFrom = addDays(from, -LOOKBACK_DAYS)
  const [res, blk, exp] = await Promise.all([
    db.from('reservations').select(RESERVATION_COLUMNS)
      .eq('tenant_id', tenantId).in('property_id', ids).in('status', ['confirmed', 'hold'])
      .lt('check_in_date', to).gt('check_out_date', lookFrom),
    db.from('external_blocks').select(BLOCK_COLUMNS)
      .eq('tenant_id', tenantId).in('property_id', ids).is('removed_at', null)
      .lt('start_date', to).gt('end_date', lookFrom),
    db.from('property_expenses').select(EXPENSE_COLUMNS)
      .eq('tenant_id', tenantId).in('property_id', ids)
      .gte('expense_date', from).lt('expense_date', to),
  ])
  for (const r of [res, blk, exp]) if (r.error) throw new Error(r.error.message)
  return {
    from, to, properties,
    reservations: mapReservations((res.data ?? []) as Row[]),
    blocks: mapBlocks((blk.data ?? []) as Row[]),
    expenses: mapExpenses((exp.data ?? []) as Row[]),
  }
}

export async function loadOwnerFinance(
  db: SupabaseClient, tenantId: string, properties: { id: string; name: string }[], today: string,
): Promise<{ year: FinanceSummary; month: FinanceSummary }> {
  const p = ownerPeriods(today)
  let withFee: { id: string; name: string; feePct?: number | null }[] = properties
  if (properties.length > 0) {
    const { data, error } = await db.from('properties').select(PROPERTY_FEE_COLUMNS)
      .eq('tenant_id', tenantId).in('id', properties.map(x => x.id))
    if (error) throw new Error(error.message)
    const fees = mapFeePcts((data ?? []) as Row[])
    withFee = properties.map(x => ({ ...x, feePct: fees.get(x.id) ?? null }))
  }
  const [year, month] = await Promise.all([
    loadFinanceInput(db, tenantId, withFee, p.year.from, p.year.to),
    loadFinanceInput(db, tenantId, withFee, p.month.from, p.month.to),
  ])
  return { year: summarize(year), month: summarize(month) }
}
