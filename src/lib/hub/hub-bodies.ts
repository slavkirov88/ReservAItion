import { z } from 'zod'
import { fromMs, toMs } from './dates'
import { isUuid } from './ids'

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
