import { z } from 'zod'

export const PLACE_CATEGORIES = ['restaurant', 'beach', 'sight', 'shop', 'pharmacy', 'other'] as const
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number]
export const MAX_PLACES = 60

export const CATEGORY_LABELS: Record<'bg' | 'en', Record<PlaceCategory, string>> = {
  bg: { restaurant: 'Ресторанти', beach: 'Плажове', sight: 'Забележителности', shop: 'Магазини', pharmacy: 'Аптеки', other: 'Друго' },
  en: { restaurant: 'Restaurants', beach: 'Beaches', sight: 'Sights', shop: 'Shops', pharmacy: 'Pharmacies', other: 'Other' },
}

/** Градът се сравнява без значение от главни букви и интервали. */
export const normCity = (c: string | null | undefined) => (c ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('bg')

const mapUrl = z.string().trim().max(500).refine(v => v === '' || /^https:\/\/\S+$/.test(v), 'Линкът към картата трябва да започва с https://').default('')

const bodySchema = z.object({
  category: z.enum(PLACE_CATEGORIES, { error: 'Избери категория' }),
  name: z.string().trim().min(1, 'Напиши име').max(150, 'Името е твърде дълго'),
  description: z.string().trim().max(1000, 'Описанието е твърде дълго').default(''),
  mapUrl,
  nameEn: z.string().trim().max(300).optional(),
  descriptionEn: z.string().trim().max(2000).optional(),
})
export type PlaceBody = z.infer<typeof bodySchema>

const createSchema = bodySchema.extend({
  city: z.string().trim().max(100).optional(),
  propertyId: z.uuid().optional(),
}).refine(v => !!normCity(v.city) !== !!v.propertyId, 'Мястото е или за град, или за един имот')

const firstError = (e: z.ZodError) => e.issues.find(i => !i.message.startsWith('Invalid'))?.message ?? 'Невалидни данни'

export function parsePlaceBody(body: unknown): { ok: true; value: PlaceBody } | { ok: false; error: string } {
  const r = bodySchema.safeParse(body)
  return r.success ? { ok: true, value: r.data } : { ok: false, error: firstError(r.error) }
}

export function parsePlaceCreate(body: unknown):
  { ok: true; value: PlaceBody & { city: string | null; propertyId: string | null } } | { ok: false; error: string } {
  const r = createSchema.safeParse(body)
  if (!r.success) return { ok: false, error: firstError(r.error) }
  const city = normCity(r.data.city)
  return { ok: true, value: { ...r.data, city: city || null, propertyId: r.data.propertyId ?? null } }
}

export interface Place {
  id: string
  city: string | null
  propertyId: string | null
  category: PlaceCategory
  name: string
  description: string
  nameEn: string
  descriptionEn: string
  mapUrl: string
  position: number
}

export const PLACE_COLUMNS = 'id, city, property_id, category, name, description, name_en, description_en, map_url, position'

export function placeFromRow(r: Record<string, unknown>): Place {
  const cat = String(r.category)
  return {
    id: String(r.id), city: r.city == null ? null : String(r.city), propertyId: r.property_id == null ? null : String(r.property_id),
    category: (PLACE_CATEGORIES as readonly string[]).includes(cat) ? (cat as PlaceCategory) : 'other',
    name: String(r.name ?? ''), description: String(r.description ?? ''), nameEn: String(r.name_en ?? ''),
    descriptionEn: String(r.description_en ?? ''), mapUrl: String(r.map_url ?? ''), position: Number(r.position ?? 0),
  }
}

export function placeFor(p: Place, lang: 'bg' | 'en'): { name: string; description: string } {
  if (lang === 'bg') return { name: p.name, description: p.description }
  return { name: p.nameEn || p.name, description: p.descriptionEn || p.description }
}

/** Местата по категории в реда на PLACE_CATEGORIES; първо градските, после своите на имота. */
export function groupPlaces(places: Place[]): { category: PlaceCategory; items: Place[] }[] {
  const sorted = [...places].sort((a, b) => Number(a.propertyId != null) - Number(b.propertyId != null) || a.position - b.position)
  return PLACE_CATEGORIES.map(category => ({ category, items: sorted.filter(p => p.category === category) })).filter(g => g.items.length > 0)
}
