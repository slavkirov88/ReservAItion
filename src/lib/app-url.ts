// Абсолютен адрес на хъба за линкове извън браузъра (Телеграм бутони).
// Телеграм приема само https адреси, затова localhost и празно падат към продукцията.
const FALLBACK = 'https://reservaition.io'

export function appBase(env: Record<string, string | undefined> = process.env): string {
  const own = env.HUB_APP_URL?.trim()
  if (own && own.startsWith('https://')) return own.replace(/\/+$/, '')
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (vercel && !vercel.includes('localhost')) return `https://${vercel.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
  return FALLBACK
}

export function appUrl(path: string, env?: Record<string, string | undefined>): string {
  return `${appBase(env)}${path.startsWith('/') ? path : `/${path}`}`
}

/** Линк към една резервация в хъба (мобилна страница). */
export const reservationUrl = (id: string) => appUrl(`/properties/r/${id}`)

/** Пропуска само вътрешни пътища: '/x', но не '//evil.com' или '/\\evil.com'. */
export function safeNext(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 500) return null
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\')) return null
  if (/[\r\n]/.test(v)) return null
  return v
}
