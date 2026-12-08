import { z } from 'zod'
import { fromMs, toMs } from './dates'
import { isUuid } from './ids'
import { moneyNullable } from './money'

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

function isRealDate(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const ms = toMs(day)
  return Number.isFinite(ms) && fromMs(ms) === day
}

const uuid = z.string().refine(isUuid, 'Невалиден идентификатор')

const guestInfoSchema = z.object({
  adults: z.number().int().min(1).max(30),
  children: z.number().int().min(0).max(30).default(0),
  cot: z.boolean().default(false),
  extraTowels: z.number().int().min(0).max(50).default(0),
  extraSheets: z.number().int().min(0).max(50).default(0),
  note: z.string().max(500).default(''),
})

const cleaningTaskSchema = z.object({
  propertyId: uuid,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate, 'Невалидна дата'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  note: z.string().max(500).default(''),
})

const linkSchema = z.object({
  kind: z.enum(['cleaner', 'owner']),
  label: z.string().max(100).default(''),
  propertyIds: z.array(uuid).max(200).default([]),
  groupLabel: z.string().max(100).nullable().optional(),
})

export type GuestInfoBody = z.infer<typeof guestInfoSchema>
export type CleaningTaskBody = z.infer<typeof cleaningTaskSchema>
export type LinkBody = z.infer<typeof linkSchema>

function parseWith<T>(schema: z.ZodType<T>, body: unknown): Result<T> {
  const parsed = schema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  return { ok: true, value: parsed.data }
}

export const parseGuestInfoBody = (body: unknown): Result<GuestInfoBody> => parseWith(guestInfoSchema, body)
export const parseCleaningTaskBody = (body: unknown): Result<CleaningTaskBody> => parseWith(cleaningTaskSchema, body)
export const parseLinkBody = (body: unknown): Result<LinkBody> => parseWith(linkSchema, body)

const blockPatchSchema = z.object({
  adults: z.number().int().min(1).max(30).optional(),
  children: z.number().int().min(0).max(30).default(0),
  cot: z.boolean().default(false),
  extraTowels: z.number().int().min(0).max(50).default(0),
  extraSheets: z.number().int().min(0).max(50).default(0),
  note: z.string().max(500).default(''),
  totalAmount: moneyNullable,
  paidAmount: moneyNullable,
})

export interface BlockPatchBody {
  /** присъства само ако е подаден adults; тогава замества guest_info както досега */
  guestInfo?: GuestInfoBody
  /** undefined = не пипай, null = изчисти */
  totalAmount?: number | null
  paidAmount?: number | null
}

/** PATCH на външен блок: гости (adults задължителен, ако се пипат гостите) и/или суми. Поне едно от двете. */
export function parseBlockPatchBody(body: unknown): Result<BlockPatchBody> {
  const parsed = blockPatchSchema.safeParse(body)
  if (!parsed.success) return { ok: false, error: 'Невалидно тяло на заявката' }
  const b = parsed.data
  const raw = body as Record<string, unknown>
  const hasGuestKeys = ['children', 'cot', 'extraTowels', 'extraSheets', 'note'].some(k => k in raw)
  if (b.adults === undefined && hasGuestKeys) return { ok: false, error: 'Невалидно тяло на заявката' }
  if (b.adults === undefined && b.totalAmount === undefined && b.paidAmount === undefined) {
    return { ok: false, error: 'Невалидно тяло на заявката' }
  }
  if (b.totalAmount != null && b.paidAmount != null && b.paidAmount > b.totalAmount) {
    return { ok: false, error: 'Платеното не може да е повече от общата сума' }
  }
  const value: BlockPatchBody = {}
  if (b.adults !== undefined) {
    value.guestInfo = { adults: b.adults, children: b.children, cot: b.cot, extraTowels: b.extraTowels, extraSheets: b.extraSheets, note: b.note }
  }
  if (b.totalAmount !== undefined) value.totalAmount = b.totalAmount
  if (b.paidAmount !== undefined) value.paidAmount = b.paidAmount
  return { ok: true, value }
}
