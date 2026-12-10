import { z } from 'zod'

export const MEDIA_BUCKET = 'guest-media'
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024
export const MAX_MEDIA_PER_OWNER = 30
/** Колко дълго важи линкът към файл, който виждат гостът и Slav. */
export const SIGNED_URL_SECONDS = 3600

export const MEDIA_SECTIONS = ['arrival', 'entrance', 'parking', 'apartment'] as const
export type MediaSection = (typeof MEDIA_SECTIONS)[number]
export type OwnerType = 'property' | 'appliance' | 'place'
export type MediaKind = 'image' | 'video'

export const SECTION_LABELS: Record<MediaSection, string> = {
  arrival: 'Как се стига', entrance: 'Вход и ключ', parking: 'Паркинг', apartment: 'Апартаментът',
}

const MIME_EXT: Record<string, { ext: string; kind: MediaKind }> = {
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'video/mp4': { ext: 'mp4', kind: 'video' },
  'video/quicktime': { ext: 'mov', kind: 'video' },
  'video/webm': { ext: 'webm', kind: 'video' },
}
export const ACCEPTED_MIME = Object.keys(MIME_EXT)

// Местата идват в част 3; дотогава имот (с раздел) и уред (без раздел).
const ownerShape = {
  ownerType: z.enum(['property', 'appliance']),
  ownerId: z.uuid(),
  section: z.enum(MEDIA_SECTIONS).nullish(),
}
type OwnerFields = { ownerType: 'property' | 'appliance'; section?: MediaSection | null }
function checkOwner(v: OwnerFields, ctx: z.RefinementCtx) {
  if (v.ownerType === 'property' && !v.section) ctx.addIssue({ code: 'custom', path: ['section'], message: 'Избери раздел' })
  if (v.ownerType !== 'property' && v.section) ctx.addIssue({ code: 'custom', path: ['section'], message: 'Уредът няма раздел' })
}
const normSection = <V extends OwnerFields>(v: V) => ({ ...v, section: v.ownerType === 'property' ? (v.section ?? null) : null })

const uploadSchema = z.object({
  ...ownerShape,
  mime: z.string().refine(m => m in MIME_EXT, 'Позволени са снимки (JPG, PNG, WebP) и клипове (MP4, MOV, WebM)'),
  size: z.number().int().positive().max(MAX_MEDIA_BYTES, 'Файлът е над 50 MB. Скъси клипа до около 1 минута.'),
}).superRefine(checkOwner).transform(normSection)
export type UploadRequest = z.infer<typeof uploadSchema> & { ext: string; kind: MediaKind }

const fail = (e: z.ZodError) => e.issues.find(i => i.message && !i.message.startsWith('Invalid'))?.message ?? 'Невалидни данни'

export function parseUploadRequest(body: unknown): { ok: true; value: UploadRequest } | { ok: false; error: string } {
  const r = uploadSchema.safeParse(body)
  if (!r.success) return { ok: false, error: fail(r.error) }
  return { ok: true, value: { ...r.data, ...MIME_EXT[r.data.mime] } }
}

/** Пътят винаги започва с наемателя; името е случайно, за да не се познава. */
export function mediaPath(tenantId: string, fileId: string, ext: string): string {
  return `${tenantId}/${fileId}.${ext}`
}

const PATH_RE = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\.(jpg|png|webp|mp4|mov|webm)$/
export function pathBelongsTo(path: string, tenantId: string): boolean {
  const m = PATH_RE.exec(path)
  return !!m && m[1] === tenantId
}
export function kindFromPath(path: string): MediaKind | null {
  const m = PATH_RE.exec(path)
  if (!m) return null
  return ['mp4', 'mov', 'webm'].includes(m[3]) ? 'video' : 'image'
}

const createSchema = z.object({
  ...ownerShape,
  path: z.string().max(200),
  size: z.number().int().positive().max(MAX_MEDIA_BYTES),
  caption: z.string().trim().max(300).default(''),
}).superRefine(checkOwner).transform(normSection)
export type MediaCreate = z.infer<typeof createSchema>
export function parseMediaCreate(body: unknown): { ok: true; value: MediaCreate } | { ok: false; error: string } {
  const r = createSchema.safeParse(body)
  return r.success ? { ok: true, value: r.data } : { ok: false, error: fail(r.error) }
}

const patchSchema = z.object({
  caption: z.string().trim().max(300).optional(),
  captionEn: z.string().trim().max(600).optional(),
}).refine(v => v.caption !== undefined || v.captionEn !== undefined, 'Няма полета за промяна')
export function parseMediaPatch(body: unknown): { ok: true; value: z.infer<typeof patchSchema> } | { ok: false; error: string } {
  const r = patchSchema.safeParse(body)
  return r.success ? { ok: true, value: r.data } : { ok: false, error: fail(r.error) }
}

export interface MediaItem {
  id: string
  section: MediaSection | null
  kind: MediaKind
  caption: string
  captionEn: string
  url: string
}

/** Кои раздели гостът има право да вижда. Вход и паркинг само заедно с кода. Медията на уредите следва 'apartment'. */
export function visibleSections(v: { confirmed: boolean; accessShown: boolean }): Set<MediaSection> {
  const s = new Set<MediaSection>()
  if (!v.confirmed) return s
  s.add('arrival')
  s.add('apartment')
  if (v.accessShown) { s.add('entrance'); s.add('parking') }
  return s
}

/** Надписът на езика на госта; английският пада към българския. */
export const captionFor = (m: { caption: string; captionEn: string }, lang: 'bg' | 'en') => (lang === 'en' && m.captionEn ? m.captionEn : m.caption)
