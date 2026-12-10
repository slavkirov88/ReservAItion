import { z } from 'zod'

const text = (max: number) => z.string().trim().max(max).default('')

const faqItem = z.object({ q: z.string().trim().min(1).max(200), a: z.string().trim().min(1).max(1500) })

const schema = z.object({
  checkInTime: text(60),
  checkOutTime: text(60),
  address: text(500),
  mapUrl: z.string().trim().max(500).refine(v => v === '' || /^https:\/\/\S+$/.test(v), 'Линкът трябва да започва с https://').default(''),
  entrance: text(3000),
  wifiName: text(100),
  wifiPassword: text(100),
  parking: text(1000),
  rules: text(3000),
  checkOutInfo: text(2000),
  phone: text(40),
  faq: z.array(faqItem).max(20).default([]),
})

export type GuestContent = z.infer<typeof schema>
export type FaqItem = z.infer<typeof faqItem>

export const EMPTY_CONTENT: GuestContent = schema.parse({})

/** Полета, които не се превеждат (линкът към картата, името и паролата на Wi-Fi и телефонът са едни и същи на всеки език). */
export const UNTRANSLATED_KEYS = ['wifiName', 'wifiPassword', 'phone', 'mapUrl'] as const

/** Празните въпроси и отговори се махат, непознатите полета се игнорират. */
export function parseGuestContent(raw: unknown): { ok: true; value: GuestContent } | { ok: false; error: string } {
  const input = raw && typeof raw === 'object' ? { ...(raw as Record<string, unknown>) } : raw
  if (input && typeof input === 'object' && Array.isArray((input as Record<string, unknown>).faq)) {
    ;(input as Record<string, unknown>).faq = ((input as Record<string, unknown>).faq as unknown[]).filter(f => {
      const o = f as { q?: unknown; a?: unknown } | null
      return !!o && (String(o.q ?? '').trim() !== '' || String(o.a ?? '').trim() !== '')
    })
  }
  const p = schema.safeParse(input)
  if (!p.success) {
    const bad = p.error.issues.find(i => i.path[0] === 'mapUrl')
    return { ok: false, error: bad ? 'Линкът към картата трябва да започва с https://' : 'Невалидни данни за страницата на госта' }
  }
  return { ok: true, value: p.data }
}

/** Съдържание от базата (jsonb); невалидното става празно. */
export function contentFromDb(raw: unknown): GuestContent {
  const p = parseGuestContent(raw ?? {})
  return p.ok ? p.value : EMPTY_CONTENT
}
