export const MAX_FEED_BYTES = 2_000_000

const BOOKING = /(^|\.)booking\.com$/i
const AIRBNB = /(^|\.)airbnb\.[a-z]{2,}(\.[a-z]{2,})?$/i

/** Само https към Booking/Airbnb; без IP адреси, потребител/парола и чужди домейни (SSRF защита). */
export function isAllowedFeedUrl(url: string): boolean {
  let u: URL
  try { u = new URL(url) } catch { return false }
  if (u.protocol !== 'https:') return false
  if (u.username || u.password) return false
  const host = u.hostname
  if (host.startsWith('[') || host.includes(':')) return false // IPv6
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false // IPv4
  return BOOKING.test(host) || AIRBNB.test(host)
}
