export const runtime = 'nodejs'

import { serviceDb } from '@/lib/hub/db'
import { CHAT_SORRY, hubChatReply, loadHubAssistant, sseText } from '@/lib/hub/guest-assistant'
import { WIDGET_MAX_MESSAGE } from '@/lib/hub/widget-chat'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

export async function POST(request: Request, { params }: { params: Promise<{ apiKey: string }> }) {
  const { apiKey } = await params
  let body: { message?: unknown; history?: unknown }
  try { body = await request.json() } catch { return Response.json({ error: 'Bad request' }, { status: 400, headers: CORS_HEADERS }) }
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, WIDGET_MAX_MESSAGE) : ''
  if (!message) return Response.json({ error: 'Empty message' }, { status: 400, headers: CORS_HEADERS })

  const db = serviceDb()
  const { data: tenant } = await db.from('tenants').select('id').eq('public_api_key', apiKey).maybeSingle()
  if (!tenant) return Response.json({ error: 'Invalid API key' }, { status: 401, headers: CORS_HEADERS })

  try {
    const ctx = await loadHubAssistant(db, tenant.id)
    if (!ctx) return sseText(CHAT_SORRY, CORS_HEADERS)
    return sseText(await hubChatReply(ctx, message, body.history), CORS_HEADERS)
  } catch (e) {
    console.error('[widget] chat error', e instanceof Error ? e.message : e)
    return sseText(CHAT_SORRY, CORS_HEADERS)
  }
}
