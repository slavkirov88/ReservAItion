import { createClient as createSupabase, type SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '../supabase/server'

/** Нетипизиран клиент със service role: заобикаля RLS. Само за cron и публични страници. */
export function serviceDb(): SupabaseClient {
  return createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
}

export interface TenantContext {
  tenantId: string
  tenant: {
    id: string; business_name: string; bank_iban: string | null; bank_name: string | null; company_name: string | null; deposit_percent: number | null
    alt_bank_iban: string | null; alt_bank_name: string | null; alt_company_name: string | null
  }
  /** сесиен клиент: RLS важи. Ако собственикът има няколко наематели, се взема най-старият. */
  db: SupabaseClient
}

export async function requireTenant(): Promise<TenantContext | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const db = supabase as unknown as SupabaseClient
  const { data: tenant } = await db
    .from('tenants')
    .select('id, business_name, bank_iban, bank_name, company_name, deposit_percent, alt_bank_iban, alt_bank_name, alt_company_name')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (!tenant) return null
  return { tenantId: tenant.id, tenant, db }
}
