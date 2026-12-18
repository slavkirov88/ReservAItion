import type { SupabaseClient } from '@supabase/supabase-js'
import { splitDeposit } from './payment-code'

export type GroupActionResult = { ok: true; count: number } | { ok: false; status: number; error: string }

/**
 * „Платено“ или „Освободи“ за задържана група: засяга всички задържани апартаменти в нея.
 * При „Платено“ общото капаро се разпределя между апартаментите пропорционално на цената им,
 * за да излязат правилни отчетите по апартамент. Вече въведено платено не се пипа.
 */
export async function applyGroupAction(db: SupabaseClient, groupId: string, action: 'paid' | 'release'): Promise<GroupActionResult> {
  const { data: g } = await db.from('reservation_groups').select('deposit_amount').eq('id', groupId).maybeSingle()
  const { data: members, error } = await db.from('reservations')
    .select('id, notes, total_amount, paid_amount').eq('group_id', groupId).eq('status', 'hold').order('check_in_date').order('id')
  if (error) return { ok: false, status: 500, error: error.message }
  if (!members?.length) return { ok: false, status: 409, error: 'Няма задържани апартаменти в тази група (може вече да са платени, отказани или изтекли)' }

  const deposit = g?.deposit_amount != null ? Number(g.deposit_amount) : 0
  const shares = action === 'paid' && deposit > 0
    ? splitDeposit(deposit, members.map(m => (m.total_amount == null ? null : Number(m.total_amount))))
    : members.map(() => 0)

  let count = 0
  for (let i = 0; i < members.length; i++) {
    const m = members[i]
    let patch: Record<string, unknown>
    if (action === 'paid') {
      patch = { status: 'confirmed', hold_expires_at: null }
      if (shares[i] > 0 && (m.paid_amount == null || Number(m.paid_amount) === 0)) patch.paid_amount = shares[i]
    } else {
      const prev = typeof m.notes === 'string' ? m.notes.trim() : ''
      patch = { status: 'cancelled', hold_expires_at: null, notes: prev ? `${prev}\nОсвободена ръчно (група)` : 'Освободена ръчно (група)' }
    }
    // .eq('status','hold') пази от състезание с крона или с друго натискане
    const { data, error: e } = await db.from('reservations').update(patch).eq('id', m.id).eq('status', 'hold').select('id')
    if (e) return { ok: false, status: 500, error: e.message }
    count += data?.length ?? 0
  }
  return { ok: true, count }
}
