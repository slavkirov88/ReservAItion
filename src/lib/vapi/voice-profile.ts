import type { SupabaseClient } from '@supabase/supabase-js'
import { WIDGET_PROPERTY_SELECT, propertiesText, widgetPropertyFromRow } from '@/lib/hub/widget-chat'
import type { VapiProfile } from './vapi-service'

/**
 * Данните за инструкциите на гласовия рецепционист.
 * Наемател с имоти в хъба: имотите от хъба (без старите стаи и без текста от
 * стария сайт, който може да противоречи). Иначе: старите типове стаи, както досега.
 */
export async function loadVoiceProfile(
  db: SupabaseClient,
  tenant: { id: string; address?: string | null; website_content?: string | null },
): Promise<VapiProfile> {
  const [profileRes, propsRes] = await Promise.all([
    db.from('business_profiles').select('faqs, booking_rules, welcome_message_bg').eq('tenant_id', tenant.id).maybeSingle(),
    db.from('properties').select(WIDGET_PROPERTY_SELECT).eq('tenant_id', tenant.id).eq('active', true).order('name'),
  ])
  const profile = profileRes.data as { faqs?: unknown; booking_rules?: string | null; welcome_message_bg?: string | null } | null
  const base = {
    faqs: Array.isArray(profile?.faqs) ? (profile.faqs as VapiProfile['faqs']) : [],
    booking_rules: profile?.booking_rules || '',
    welcome_message_bg: profile?.welcome_message_bg || 'Здравейте! Как мога да ви помогна?',
    address: tenant.address || '',
  }

  const properties = (propsRes.data ?? []).map(r => widgetPropertyFromRow(r as Record<string, unknown>))
  if (properties.length > 0) {
    return { ...base, room_types: [], properties_text: propertiesText(properties) }
  }

  const { data: roomTypes } = await db.from('room_types')
    .select('name, capacity, price_per_night')
    .eq('tenant_id', tenant.id)
  return { ...base, room_types: roomTypes ?? [], website_content: tenant.website_content || undefined }
}
