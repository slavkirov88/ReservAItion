import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createVapiAssistant, updateVapiAssistant } from '@/lib/vapi/vapi-service'
import { loadVoiceProfile } from '@/lib/vapi/voice-profile'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, business_name, vapi_assistant_id, vapi_phone_number, languages, address')
    .eq('owner_id', user.id)
    // Собственикът може да има няколко наематели (напр. демо): взима се най-старият, както в хъба.
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!tenant) return NextResponse.json({ error: 'No tenant' }, { status: 404 })

  return NextResponse.json({
    tenant_id: tenant.id,
    vapi_assistant_id: tenant.vapi_assistant_id || null,
    vapi_phone_number: tenant.vapi_phone_number || null,
  })
}

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, business_name, languages, address, website_content, vapi_assistant_id')
    .eq('owner_id', user.id)
    // Собственикът може да има няколко наематели (напр. демо): взима се най-старият, както в хъба.
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!tenant) return NextResponse.json({ error: 'No tenant' }, { status: 404 })

  const vapiProfile = await loadVoiceProfile(supabase as unknown as SupabaseClient, tenant)
  const vapiTenant = { id: tenant.id, business_name: tenant.business_name, languages: tenant.languages || ['bg'] }

  try {
    let assistantId = tenant.vapi_assistant_id

    if (assistantId) {
      try {
        await updateVapiAssistant(assistantId, vapiTenant, vapiProfile)
      } catch {
        // Assistant not found in VAPI — create a new one
        const result = await createVapiAssistant(vapiTenant, vapiProfile)
        assistantId = result.assistantId
        await supabase
          .from('tenants')
          .update({ vapi_assistant_id: assistantId })
          .eq('id', tenant.id)
      }
    } else {
      const result = await createVapiAssistant(vapiTenant, vapiProfile)
      assistantId = result.assistantId
      await supabase
        .from('tenants')
        .update({ vapi_assistant_id: assistantId })
        .eq('id', tenant.id)
    }

    return NextResponse.json({ vapi_assistant_id: assistantId })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Vapi error' },
      { status: 500 }
    )
  }
}
