import type { SupabaseClient } from '@supabase/supabase-js'
import type { ListRow } from './reservation-list'
import { splitDeposit } from './payment-code'

/** Резервациите от група нямат собствено капаро: общото е в групата. Тук смятаме дяла на всеки апартамент (по цена). */
export async function attachGroupDeposits(db: SupabaseClient, rows: ListRow[]): Promise<ListRow[]> {
  const gids = [...new Set(rows.map(r => r.groupId).filter((g): g is string => !!g))]
  if (gids.length === 0) return rows
  const [{ data: groups }, { data: members }] = await Promise.all([
    db.from('reservation_groups').select('id, deposit_amount').in('id', gids),
    db.from('reservations').select('id, group_id, total_amount, check_in_date').in('group_id', gids).in('status', ['hold', 'confirmed']),
  ])
  const dep = new Map((groups ?? []).map(g => [String((g as { id: unknown }).id), (g as { deposit_amount: unknown }).deposit_amount == null ? null : Number((g as { deposit_amount: unknown }).deposit_amount)]))
  const byGroup = new Map<string, { id: string; total: number | null; at: string }[]>()
  for (const m of (members ?? []) as { id: string; group_id: string; total_amount: unknown; check_in_date: unknown }[]) {
    const list = byGroup.get(m.group_id) ?? []
    list.push({ id: m.id, total: m.total_amount == null ? null : Number(m.total_amount), at: String(m.check_in_date) })
    byGroup.set(m.group_id, list)
  }
  return rows.map(r => {
    if (!r.groupId) return r
    const groupDeposit = dep.get(r.groupId) ?? null
    if (groupDeposit == null) return { ...r, groupDeposit: null }
    const list = (byGroup.get(r.groupId) ?? []).sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
    const shares = splitDeposit(groupDeposit, list.map(m => m.total))
    const i = list.findIndex(m => m.id === r.id)
    return { ...r, groupDeposit, depositAmount: i >= 0 ? shares[i] : r.depositAmount }
  })
}
