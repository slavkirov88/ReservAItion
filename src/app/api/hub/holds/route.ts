import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { propertyName } from '@/lib/hub/sync-runner'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await ctx.db.from('reservations')
    .select('id, guest_name, guest_phone, check_in_date, check_out_date, hold_expires_at, deposit_amount, total_amount, paid_amount, properties(name)')
    .eq('status', 'hold').order('hold_expires_at')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const holds = (data ?? []).map(({ properties, ...h }) => ({ ...h, propertyName: propertyName(properties) }))
  return NextResponse.json({ holds })
}
