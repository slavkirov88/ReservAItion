import Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, todayInSofia } from './dates'
import { findAvailability } from './availability'
import { loadOccupancyMany } from './occupancy-store'
import type { PricingSeason } from './pricing'
import { loadSeasonRates, loadSeasons, ratesToMap, toPricingSeasons } from './season-store'
import { sendTelegram } from '../lead-notify'
import {
  WIDGET_ALT_SHIFT_DAYS, WIDGET_MAX_TOOL_ROUNDS, WIDGET_PROPERTY_SELECT,
  buildWidgetPrompt, cleanHistory, filterProperties, findAlternatives, formatWidgetAvailability,
  inquiryFields, matchProperty, parseInquiry, parseStayQuery, widgetPropertyFromRow,
  type StayQuery, type WidgetFaq, type WidgetInquiry, type WidgetProperty,
} from './widget-chat'

/**
 * Рецепционистът за гости (чат на сайта и телефон): едно място, което отговаря
 * от имотите в хъба. Чатът и гласовият асистент викат едни и същи функции.
 */

export interface HubAssistant {
  db: SupabaseClient
  tenantId: string
  businessName: string
  today: string
  properties: WidgetProperty[]
  seasons: PricingSeason[]
  bookingRules: string | null
  faqs: WidgetFaq[]
}

/** null, ако наемателят няма активни имоти в хъба (тогава остава старият рецепционист). */
export async function loadHubAssistant(db: SupabaseClient, tenantId: string): Promise<HubAssistant | null> {
  const [propsRes, tenantRes, profileRes] = await Promise.all([
    db.from('properties').select(WIDGET_PROPERTY_SELECT).eq('tenant_id', tenantId).eq('active', true).order('name'),
    db.from('tenants').select('business_name').eq('id', tenantId).maybeSingle(),
    db.from('business_profiles').select('faqs, booking_rules').eq('tenant_id', tenantId).maybeSingle(),
  ])
  if (propsRes.error) throw new Error(propsRes.error.message)
  const properties = (propsRes.data ?? []).map(r => widgetPropertyFromRow(r as Record<string, unknown>))
  if (properties.length === 0) return null
  const seasons = (await loadSeasons(db, tenantId)).flatMap(toPricingSeasons)
  const rates = await loadSeasonRates(db, tenantId, properties.map(p => p.id))
  for (const p of properties) p.seasonRates = ratesToMap(rates[p.id])
  const faqs = Array.isArray(profileRes.data?.faqs) ? (profileRes.data.faqs as WidgetFaq[]) : []
  return {
    db, tenantId, today: todayInSofia(), properties, seasons, faqs,
    businessName: String(tenantRes.data?.business_name ?? ''),
    bookingRules: (profileRes.data?.booking_rules as string | null | undefined) ?? null,
  }
}

/** Свободни имоти и цена за периода; ако всичко е заето, и други свободни дати около него. */
export async function checkStay(ctx: HubAssistant, q: StayQuery): Promise<string> {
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

export type InquiryChannel = 'chat' | 'phone'
const CHANNEL_TITLE: Record<InquiryChannel, string> = {
  chat: 'Запитване от чата на сайта',
  phone: 'Запитване по телефона (AI рецепционист)',
}

/** Праща запитването в Telegram с проверка дали още е свободно и цената. */
export async function sendHubInquiry(ctx: HubAssistant, v: WidgetInquiry, channel: InquiryChannel): Promise<{ ok: boolean }> {
  const prop = matchProperty(ctx.properties, v.property)
  let available = 'не е проверено'
  let price = ''
  if (v.check_in && v.check_out) {
    const q = parseStayQuery({ check_in: v.check_in, check_out: v.check_out, guests: v.guests }, ctx.today)
    if (q.ok) {
      const occupancy = await loadOccupancyMany(ctx.db, ctx.properties.map(p => p.id), q.value.checkIn, q.value.checkOut)
      const out = findAvailability({ from: q.value.checkIn, to: q.value.checkOut, guests: q.value.guests, properties: ctx.properties, seasons: ctx.seasons, occupancy })
      if (prop) {
        const hit = out.free.find(r => r.propertyId === prop.id)
        available = hit ? 'да' : 'НЕ (заето или не става за този брой гости)'
        if (hit?.quote) price = `${hit.quote.total} € (${hit.quote.description})`
      } else {
        available = out.free.length ? `свободни: ${out.free.map(r => r.name).join(', ')}` : 'няма свободен имот'
      }
    }
  }
  const ok = await sendTelegram(CHANNEL_TITLE[channel], inquiryFields(v, { property: prop?.name ?? null, available, price }))
  if (!ok) console.error('[assistant] inquiry telegram failed', channel)
  return { ok }
}

// ── Чатът на сайта ────────────────────────────────────────────────────────────

// Бърз и евтин модел за публичен чат.
const CHAT_MODEL = 'claude-haiku-5-5'
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || 'placeholder' })

export const CHAT_SORRY = 'Извинете, в момента не мога да отговоря. Моля, опитайте отново след малко.'

const CHAT_TOOLS: Anthropic.Tool[] = [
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

async function runChatTool(ctx: HubAssistant, call: Anthropic.ToolUseBlock): Promise<Anthropic.ToolResultBlockParam> {
  const done = (content: string, isError = false): Anthropic.ToolResultBlockParam =>
    ({ type: 'tool_result', tool_use_id: call.id, content, ...(isError ? { is_error: true } : {}) })
  try {
    if (call.name === 'check_availability') {
      const q = parseStayQuery(call.input, ctx.today)
      if (!q.ok) return done(q.error, true)
      return done(await checkStay(ctx, q.value))
    }
    if (call.name === 'send_inquiry') {
      const inq = parseInquiry(call.input)
      if (!inq.ok) return done(inq.error, true)
      const { ok } = await sendHubInquiry(ctx, inq.value, 'chat')
      return ok
        ? done('Запитването е изпратено на домакина. Кажи на госта, че ще се свържем с него скоро за потвърждение.')
        : done('Запитването не можа да се изпрати. Помоли госта да се обади по телефона, посочен на сайта.', true)
    }
    return done('Непознат инструмент.', true)
  } catch (e) {
    console.error('[assistant] tool error', call.name, e instanceof Error ? e.message : e)
    return done('Временна грешка при проверката. Предложи на госта да остави телефон.', true)
  }
}

/** Един отговор на чата: модел + проверки, до WIDGET_MAX_TOOL_ROUNDS кръга. */
export async function hubChatReply(ctx: HubAssistant, message: string, history: unknown): Promise<string> {
  const system = buildWidgetPrompt({
    businessName: ctx.businessName, today: ctx.today, properties: ctx.properties,
    bookingRules: ctx.bookingRules, faqs: ctx.faqs,
  })
  const messages: Anthropic.MessageParam[] = [...cleanHistory(history), { role: 'user', content: message }]
  for (let round = 0; round <= WIDGET_MAX_TOOL_ROUNDS; round++) {
    const res = await anthropic.messages.create({
      model: CHAT_MODEL, max_tokens: 1024, system, messages, tools: CHAT_TOOLS,
      // Последният кръг: само текст, без нови проверки.
      ...(round === WIDGET_MAX_TOOL_ROUNDS ? { tool_choice: { type: 'none' as const } } : {}),
    })
    if (res.stop_reason !== 'tool_use') {
      const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('').trim()
      return text || CHAT_SORRY
    }
    const calls = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
    const results = await Promise.all(calls.map(c => runChatTool(ctx, c)))
    messages.push({ role: 'assistant', content: res.content }, { role: 'user', content: results })
  }
  return CHAT_SORRY
}

/** Отговорът на чата във формата, който уиджетът чете (SSE). */
export function sseText(text: string, headers: Record<string, string>): Response {
  return new Response(`data: ${JSON.stringify({ text })}\n\ndata: [DONE]\n\n`, {
    headers: { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  })
}
