import { z } from 'zod'

export const MAX_APPLIANCES = 30
export const APPLIANCE_PRESETS = ['Климатик', 'Бойлер', 'Пералня', 'Съдомиялна', 'Котлон', 'Фурна', 'Микровълнова', 'Кафемашина', 'Телевизор', 'Сешоар', 'Ютия'] as const

const bodySchema = z.object({
  name: z.string().trim().min(1, 'Напиши име на уреда').max(100, 'Името е твърде дълго'),
  instructions: z.string().trim().max(3000, 'Инструкцията е твърде дълга').default(''),
  nameEn: z.string().trim().max(200).optional(),
  instructionsEn: z.string().trim().max(6000).optional(),
})
export type ApplianceBody = z.infer<typeof bodySchema>

export function parseApplianceBody(body: unknown): { ok: true; value: ApplianceBody } | { ok: false; error: string } {
  const r = bodySchema.safeParse(body)
  if (r.success) return { ok: true, value: r.data }
  return { ok: false, error: r.error.issues.find(i => !i.message.startsWith('Invalid'))?.message ?? 'Невалидни данни' }
}

export interface Appliance {
  id: string
  name: string
  instructions: string
  nameEn: string
  instructionsEn: string
  position: number
}

export const APPLIANCE_COLUMNS = 'id, property_id, name, instructions, name_en, instructions_en, position'

export function applianceFromRow(r: Record<string, unknown>): Appliance {
  return {
    id: String(r.id), name: String(r.name ?? ''), instructions: String(r.instructions ?? ''),
    nameEn: String(r.name_en ?? ''), instructionsEn: String(r.instructions_en ?? ''), position: Number(r.position ?? 0),
  }
}

/** На езика на госта; английското пада към българското поле по поле. */
export function applianceFor(a: Appliance, lang: 'bg' | 'en'): { name: string; instructions: string } {
  if (lang === 'bg') return { name: a.name, instructions: a.instructions }
  return { name: a.nameEn || a.name, instructions: a.instructionsEn || a.instructions }
}
