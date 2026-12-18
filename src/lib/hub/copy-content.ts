import { z } from 'zod'
import { isUuid } from './ids'
import type { GuestContent } from './guest-page-content'

/** Тези полета са си по апартамент (код за врата, Wi-Fi) и никога не се презаписват при копиране. */
export const PER_APARTMENT_KEYS = ['entrance', 'wifiName', 'wifiPassword'] as const

/** Съдържанието на източника, но входът и Wi-Fi остават на целевия апартамент. */
export function mergeGuestContent(src: GuestContent, target: GuestContent): GuestContent {
  return { ...src, entrance: target.entrance, wifiName: target.wifiName, wifiPassword: target.wifiPassword }
}

export const COPY_PARTS = ['texts', 'appliances', 'media', 'places', 'prices'] as const
export type CopyPart = (typeof COPY_PARTS)[number]
export const MAX_COPY_TARGETS = 30
/** Снимките от пристигане и паркинг са общи за сграда; входът и „Апартаментът“ са си по апартамент. */
export const SHARED_MEDIA_SECTIONS = ['arrival', 'parking'] as const

const schema = z.object({
  targetIds: z.array(z.string().refine(isUuid, 'Невалиден идентификатор')).min(1).max(MAX_COPY_TARGETS),
  parts: z.object(Object.fromEntries(COPY_PARTS.map(p => [p, z.boolean().default(false)])) as Record<CopyPart, z.ZodDefault<z.ZodBoolean>>),
})

export interface CopyRequest { targetIds: string[]; parts: Record<CopyPart, boolean> }

export function parseCopyBody(body: unknown, sourceId: string): { ok: true; value: CopyRequest } | { ok: false; error: string } {
  const p = schema.safeParse(body)
  if (!p.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const ids = [...new Set(p.data.targetIds)]
  if (ids.includes(sourceId)) return { ok: false, error: 'Не може да копираш имот в самия него' }
  if (!COPY_PARTS.some(k => p.data.parts[k])) return { ok: false, error: 'Избери поне едно нещо за копиране' }
  return { ok: true, value: { targetIds: ids, parts: p.data.parts } }
}

/** Имотите с една и съща група като източника, без самия него. */
export function sameGroup<T extends { id: string; group_label?: string | null }>(props: T[], source: { id: string; group_label?: string | null }): T[] {
  const g = (source.group_label ?? '').trim().toLocaleLowerCase('bg')
  if (!g) return []
  return props.filter(p => p.id !== source.id && (p.group_label ?? '').trim().toLocaleLowerCase('bg') === g)
}
