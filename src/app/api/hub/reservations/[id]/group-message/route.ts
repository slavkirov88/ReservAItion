import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { depositAccountKey, pickDepositAccount } from '@/lib/hub/bank-account'
import { groupDepositMessage } from '@/lib/hub/holds'
import { buildGroupGuestMessage } from '@/lib/hub/guest-message'
import { paymentCodeOf } from '@/lib/hub/payment-code'
import { appUrl } from '@/lib/app-url'

const day = (v: unknown) => String(v).slice(0, 10)

/** Общо съобщение и общ линк (/p/[token]) за резервация, която е част от група: един платец за всички апартаменти. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  const { data: cur } = await ctx.db.from('reservations').select('group_id').eq('id', id).maybeSingle()
  const gid = (cur as { group_id?: string | null } | null)?.group_id
  if (!gid) return NextResponse.json({ group: false })

  const { data: g } = await ctx.db.from('reservation_groups').select('token, guest_name, deposit_amount, deposit_account').eq('id', gid).maybeSingle()
  if (!g) return NextResponse.json({ group: false })
  const { data: members } = await ctx.db.from('reservations')
    .select('property_id, status, check_in_date, check_out_date, total_amount, hold_expires_at, properties(name, deposit_account)')
    .eq('group_id', gid).in('status', ['hold', 'confirmed']).order('check_in_date')
  const list = (members ?? []) as unknown as {
    property_id: string; status: string; check_in_date: unknown; check_out_date: unknown; total_amount: unknown; hold_expires_at: string | null
    properties: { name?: string } | { name?: string }[] | null
  }[]
  if (list.length === 0) return NextResponse.json({ group: false })

  const ids = list.map(m => m.property_id)
  const { data: codeRows, error: codeErr } = await ctx.db.from('properties').select('id, payment_code').in('id', ids)
  const own = new Map<string, string | null>(codeErr ? [] : (codeRows ?? []).map(r => [String(r.id), (r.payment_code as string | null) ?? null]))
  const items = list.map(m => {
    const p = Array.isArray(m.properties) ? m.properties[0] : m.properties
    const name = String(p?.name ?? 'Имот')
    return {
      property: name, code: paymentCodeOf(name, own.get(m.property_id)), checkIn: day(m.check_in_date), checkOut: day(m.check_out_date),
      total: m.total_amount == null ? null : Number(m.total_amount),
    }
  })

  const link = appUrl(`/p/${g.token}`)
  const hold = list.find(m => m.status === 'hold' && m.hold_expires_at)
  const account = pickDepositAccount(ctx.tenant, depositAccountKey(g.deposit_account))
  const message = hold
    ? groupDepositMessage({
        guestName: String(g.guest_name ?? ''), deposit: g.deposit_amount == null ? null : Number(g.deposit_amount), expiresAt: String(hold.hold_expires_at),
        iban: account.iban, bankName: account.bankName, company: account.company, items,
      })
    : buildGroupGuestMessage({ guestName: String(g.guest_name ?? ''), items: items.map(i => ({ propertyName: i.property, checkIn: i.checkIn, checkOut: i.checkOut, total: i.total })) })
  return NextResponse.json({ group: true, link, message })
}
