import { z } from 'zod'
import { normalizePhone } from './phone'

export const STAGES = ['inquiry', 'accepted', 'booked', 'declined'] as const
export type Stage = (typeof STAGES)[number]
export const STAGE_LABEL: Record<Stage, string> = { inquiry: 'Запитване', accepted: 'Приел', booked: 'Резервирал', declined: 'Отказал' }

const patch = z.object({
  name: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(200).optional(),
  stage: z.enum(STAGES).optional(),
  addNote: z.string().trim().min(1).max(2000).optional(),
}).strict()

export type GuestPatch = z.infer<typeof patch>

export function parseGuestPatch(body: unknown): { ok: true; value: GuestPatch } | { ok: false; error: string } {
  const r = patch.safeParse(body)
  if (!r.success) return { ok: false, error: 'Невалидни данни' }
  if (Object.keys(r.data).length === 0) return { ok: false, error: 'Няма промяна' }
  return { ok: true, value: r.data }
}

/** Редовете за базата. Телефонът винаги се нормализира; празен или къс става null. */
export function patchColumns(p: GuestPatch): Record<string, unknown> {
  const cols: Record<string, unknown> = {}
  if (p.name !== undefined) cols.name = p.name
  if (p.email !== undefined) cols.email = p.email
  if (p.stage !== undefined) cols.stage = p.stage
  if (p.phone !== undefined) { cols.phone = p.phone; cols.phone_norm = normalizePhone(p.phone) }
  return cols
}

const create = z.object({
  name: z.string().trim().max(200).default(''),
  phone: z.string().trim().max(40).default(''),
  email: z.string().trim().max(200).default(''),
  note: z.string().trim().max(2000).optional(),
}).strict()

/** Нов гост на ръка (някой се е обадил). Нужни са име или телефон. */
export function parseGuestCreate(body: unknown): { ok: true; value: z.infer<typeof create> } | { ok: false; error: string } {
  const r = create.safeParse(body)
  if (!r.success) return { ok: false, error: 'Невалидни данни' }
  if (!r.data.name && !normalizePhone(r.data.phone)) return { ok: false, error: 'Напиши име или телефон' }
  return { ok: true, value: r.data }
}
