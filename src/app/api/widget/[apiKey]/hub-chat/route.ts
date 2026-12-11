export const runtime = 'nodejs'

import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { serviceDb } from '@/lib/hub/db'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { findAvailability } from '@/lib/hub/availability'
import { loadOccupancyMany } from '@/lib/hub/occupancy-store'
import type { PricingSeason } from '@/lib/hub/pricing'
import { loadSeasonRates, loadSeasons, ratesToMap, toPricingSeason } from '@/lib/hub/season-store'
import { sendTelegram } from '@/lib/lead-notify'
import {
  WIDGET_ALT_SHIFT_DAYS, WIDGET_MAX_MESSAGE, WIDGET_MAX_TOOL_ROUNDS, WIDGET_PROPERTY_SELECT,
  buildWidgetPrompt, cleanHistory, filterProperties, findAlternatives, formatWidgetAvailability, inquiryFields, matchProperty,
  parseInquiry, parseStayQuery, widgetPropertyFromRow,
  type StayQuery, type WidgetFaq, type WidgetProperty,
} from '@/lib/hub/widget-chat'

// Бърз и евтин модел за публичен чат.
const MODEL = 'claude-haiku-5-5'
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || 'placeholder' })

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}

const tools: Anthropic.Tool[] = [
  {
    name: 'check_availability',
    description: 'Проверява кои имоти са свободни за период и колко струва престоят. Ако всичко е заето, връща и други свободни дати със същата дължина до 2 седмици около тях. Извиквай винаги, когато гостът пита за свободни дати или цена за конкретни дати.',
    input_schema: {
      type: 'object',
      properties: {
        check_in: { type: 'string', description: 'Пристигане, YYYY-MM-DD' },
        check_out: { type: 'string', description: 'Напускане, YYYY-MM-DD' },
        guests: { type: 'integer', description: 'Брой гости, ако е известен' },
        property: { type: 'string', description: 'Име на имот, само ако гостът иска точно него' },
        pets: { type: 'boolean', description: 'true, ако гостът идва с домашен любимец' },
      },
      required: ['check_in', 'check_out'],
    },
  },
  {
    name: 'send_inquiry',
    description: 'Изпраща запитване за резервация на домакина. Извиквай само след като гостът е дал име и телефон и иска да резервира.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Име на госта' },
        phone: { type: 'string', description: 'Телефон' },
        email: { type: 'string', description: 'Имейл, по желание' },
        property: { type: 'string', description: 'Име на имота, ако е избран' },
        check_in: { type: 'string', description: 'Пристигане, YYYY-MM-DD' },
        check_out: { type: 'string', description: 'Напускане, YYYY-MM-DD' },
        guests: { type: 'integer', description: 'Брой гости' },
        note: { type: 'string', description: 'Допълнителни желания на госта' },
      },
      required: ['name', 'phone'],
    },
  },
]

interface Ctx {
  db: SupabaseClient
  tenantId: string
  today: string
  properties: WidgetProperty[]
  seasons: PricingSeason[]
}

async function availability(ctx: Ctx, q: StayQuery) {
  const occupancy = await loadOccupancyMany(ctx.db, ctx.properties.map(p => p.id), q.checkIn, q.checkOut)
  return findAvailability({ from: q.checkIn, to: q.checkOut, guests: q.guests, properties: ctx.properties, seasons: ctx.seasons, occupancy })
}

/** Проверка + други свободни дати наоколо, ако няма имот, свободен за целия период. */
async function availabilityWithAlternatives(ctx: Ctx, q: StayQuery): Promise<string> {
  const { list: properties, note } = filterProperties(ctx.properties, q)
  if (properties.length === 0) return note ?? 'Няма подходящ имот.'
  const from = addDays(q.checkIn, -WIDGET_ALT_SHIFT_DAYS)
  const to = addDays(q.checkOut, WIDGET_ALT_SHIFT_DAYS)
  const occupancy = await loadOccupancyMany(ctx.db, properties.map(p => p.id), from < ctx.today ? ctx.today : from, to)
  const base = { guests: q.guests, properties, seasons: ctx.seasons, occupancy }
  const out = findAvailability({ ...base, from: q.checkIn, to: q.checkOut })
  const alternatives = out.free.length ? [] : findAlternatives({ ...base, checkIn: q.checkIn, checkOut: q.checkOut, today: ctx.today })
  const text = formatWidgetAvailability(out, q, alternatives)
  return note ? `${note}\n${text}` : text
}

async function runTool(ctx: Ctx, call: Anthropic.ToolUseBlock): Promise<Anthropic.ToolResultBlockParam> {
  const done = (content: string, isError = false): Anthropic.ToolResultBlockParam =>
    ({ type: 'tool_result', tool_use_id: call.id, content, ...(isError ? { is_error: true } : {}) })
  try {
    if (call.name === 'check_availability') {
      const q = parseStayQuery(call.input, ctx.today)
      if (!q.ok) return done(q.error, true)
      return done(await availabilityWithAlternatives(ctx, q.value))
    }
    if (call.name === 'send_inquiry') {
      const inq = parseInquiry(call.input)
      if (!inq.ok) return done(inq.error, true)
      const v = inq.value
      const prop = matchProperty(ctx.properties, v.property)
      let available = 'не е проверено'
      let price = ''
      if (v.check_in && v.check_out) {
        const q = parseStayQuery({ check_in: v.check_in, check_out: v.check_out, guests: v.guests }, ctx.today)
        if (q.ok) {
          const out = await availability(ctx, q.value)
          if (prop) {
            const hit = out.free.find(r => r.propertyId === prop.id)
            available = hit ? 'да' : 'НЕ (заето или не става за този брой гости)'
            if (hit?.quote) price = `${hit.quote.total} € (${hit.quote.description})`
          } else {
            available = out.free.length ? `свободни: ${out.free.map(r => r.name).join(', ')}` : 'няма свободен имот'
          }
        }
      }
      const sent = await sendTelegram('Запитване от чата на сайта', inquiryFields(v, { property: prop?.name ?? null, available, price }))
      if (!sent) {
        console.error('[widget] inquiry telegram failed')
        return done('Запитването не можа да се изпрати. Помоли госта да се обади по телефона, посочен на сайта.', true)
      }
      return done('Запитването е изпратено на домакина. Кажи на госта, че ще се свържем с него скоро за потвърждение.')
    }
    return done('Непознат инструмент.', true)
  } catch (e) {
    console.error('[widget] tool error', call.name, e instanceof Error ? e.message : e)
    return done('Временна грешка при проверката. Предложи на госта да остави телефон.', true)
  }
}

function sse(text: string): Response {
  const body = `data: ${JSON.stringify({ text })}\n\ndata: [DONE]\n\n`
  return new Response(body, {
    headers: { ...CORS_HEADERS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  })
}

const SORRY = 'Извинете, в момента не мога да отговоря. Моля, опитайте отново след малко.'

export async function POST(request: Request, { params }: { params: Promise<{ apiKey: string }> }) {
  const { apiKey } = await params
  let body: { message?: unknown; history?: unknown }
  try { body = await request.json() } catch { return Response.json({ error: 'Bad request' }, { status: 400, headers: CORS_HEADERS }) }
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, WIDGET_MAX_MESSAGE) : ''
  if (!message) return Response.json({ error: 'Empty message' }, { status: 400, headers: CORS_HEADERS })

  const db = serviceDb()
  const { data: tenant } = await db.from('tenants').select('id, business_name').eq('public_api_key', apiKey).maybeSingle()
  if (!tenant) return Response.json({ error: 'Invalid API key' }, { status: 401, headers: CORS_HEADERS })

  try {
    const [propsRes, profileRes] = await Promise.all([
      db.from('properties').select(WIDGET_PROPERTY_SELECT).eq('tenant_id', tenant.id).eq('active', true).order('name'),
      db.from('business_profiles').select('faqs, booking_rules').eq('tenant_id', tenant.id).maybeSingle(),
    ])
    if (propsRes.error) throw new Error(propsRes.error.message)
    const properties = (propsRes.data ?? []).map(r => widgetPropertyFromRow(r as Record<string, unknown>))
    const seasons = (await loadSeasons(db, tenant.id)).map(toPricingSeason)
    const rates = await loadSeasonRates(db, tenant.id, properties.map(p => p.id))
    for (const p of properties) p.seasonRates = ratesToMap(rates[p.id])

    const ctx: Ctx = { db, tenantId: tenant.id, today: todayInSofia(), properties, seasons }
    const faqs = Array.isArray(profileRes.data?.faqs) ? (profileRes.data.faqs as WidgetFaq[]) : []
    const system = buildWidgetPrompt({
      businessName: String(tenant.business_name ?? ''), today: ctx.today, properties,
      bookingRules: profileRes.data?.booking_rules as string | null | undefined, faqs,
    })

    const messages: Anthropic.MessageParam[] = [...cleanHistory(body.history), { role: 'user', content: message }]
    for (let round = 0; round <= WIDGET_MAX_TOOL_ROUNDS; round++) {
      const res = await anthropic.messages.create({
        model: MODEL, max_tokens: 1024, system, messages, tools,
        // Последният кръг: само текст, без нови проверки.
        ...(round === WIDGET_MAX_TOOL_ROUNDS ? { tool_choice: { type: 'none' as const } } : {}),
      })
      if (res.stop_reason !== 'tool_use') {
        const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('').trim()
        return sse(text || SORRY)
      }
      const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      const results = await Promise.all(calls.map(c => runTool(ctx, c)))
      messages.push({ role: 'assistant', content: res.content }, { role: 'user', content: results })
    }
    return sse(SORRY)
  } catch (e) {
    console.error('[widget] chat error', e instanceof Error ? e.message : e)
    return sse(SORRY)
  }
}
