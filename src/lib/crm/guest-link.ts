import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizePhone } from './phone'

export interface GuestInput { name: string; phone: string; email?: string }

async function findByPhone(db: SupabaseClient, tenantId: string, phoneNorm: string): Promise<string | null> {
  const { data, error } = await db.from('guests').select('id').eq('tenant_id', tenantId).eq('phone_norm', phoneNorm).maybeSingle()
  if (error) throw error
  return (data as { id: string } | null)?.id ?? null
}

/**
 * Намира гост по нормализиран телефон или го създава. Връща id или null.
 * Не хвърля: грешка в CRM-а не бива да проваля записа на резервация.
 */
export async function linkGuest(db: SupabaseClient, tenantId: string, guest: GuestInput): Promise<string | null> {
  const phoneNorm = normalizePhone(guest.phone)
  if (!phoneNorm) return null
  try {
    const existing = await findByPhone(db, tenantId, phoneNorm)
    if (existing) return existing
    const { data, error } = await db.from('guests').insert({
      tenant_id: tenantId, name: guest.name, phone: guest.phone, phone_norm: phoneNorm,
      email: guest.email ?? '', source: 'reservation', stage: 'booked',
    }).select('id').single()
    if (error?.code === '23505') return await findByPhone(db, tenantId, phoneNorm)
    if (error) throw error
    return (data as { id: string }).id
  } catch (e) {
    console.error('linkGuest failed', e instanceof Error ? e.message : e)
    return null
  }
}
