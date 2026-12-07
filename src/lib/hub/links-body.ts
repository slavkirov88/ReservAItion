import { z } from 'zod'
import { isAllowedFeedUrl } from './feed-url'

export const LINK_CHANNELS = ['booking', 'airbnb'] as const
export type LinkChannel = (typeof LINK_CHANNELS)[number]

const schema = z.object({
  booking: z.string().trim().optional(),
  airbnb: z.string().trim().optional(),
})

export type LinksBody = Partial<Record<LinkChannel, string>>

/** Валидира тялото на PUT /links: празен низ = изтриване, иначе адресът трябва да мине isAllowedFeedUrl. */
export function parseLinksBody(body: unknown): { ok: true; value: LinksBody } | { ok: false; error: string } {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const value: LinksBody = {}
  for (const channel of LINK_CHANNELS) {
    const url = parsed.data[channel]
    if (url === undefined) continue
    if (url !== '' && !isAllowedFeedUrl(url)) {
      return { ok: false, error: `${channel}: линкът не е валиден адрес за iCal от Booking/Airbnb` }
    }
    value[channel] = url
  }
  return { ok: true, value }
}
