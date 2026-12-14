import { z } from 'zod'
import { normalizePhone } from './phone'

export const OWNER_STAGES = ['new', 'to_call', 'will_sign', 'signed', 'declined', 'no_fit'] as const
export type OwnerStage = (typeof OWNER_STAGES)[number]

export const OWNER_STAGE_LABEL: Record<OwnerStage, string> = {
  new: 'Нов', to_call: 'Да се обадя', will_sign: 'Ще подписва', signed: 'Подписал', declined: 'Отказал', no_fit: 'Не става',
}
/** Цветове по уговорката: синьо, жълто, светло зелено, зелено, оранжево, червено. */
export const OWNER_STAGE_CLASS: Record<OwnerStage, string> = {
  new: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  to_call: 'border-yellow-500/40 bg-yellow-500/15 text-yellow-300',
  will_sign: 'border-lime-500/40 bg-lime-500/15 text-lime-300',
  signed: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  declined: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  no_fit: 'border-red-500/40 bg-red-500/15 text-red-300',
}

const str = (max: number) => z.string().trim().max(max)

const create = z.object({
  name: str(200).min(1),
  phone: str(40).default(''),
  email: str(200).default(''),
  company: str(200).default(''),
  eik: str(20).default(''),
  stage: z.enum(OWNER_STAGES).default('new'),
  propertyType: str(200).default(''),
  location: str(200).default(''),
  propertiesCount: z.coerce.number().int().min(1).max(500).nullable().optional(),
  note: str(2000).optional(),
}).strict()

const patch = z.object({
  name: str(200).min(1).optional(),
  phone: str(40).optional(),
  email: str(200).optional(),
  company: str(200).optional(),
  eik: str(20).optional(),
  stage: z.enum(OWNER_STAGES).optional(),
  propertyType: str(200).optional(),
  location: str(200).optional(),
  propertiesCount: z.coerce.number().int().min(1).max(500).nullable().optional(),
  addNote: str(2000).min(1).optional(),
}).strict()

export type OwnerCreate = z.infer<typeof create>
export type OwnerPatch = z.infer<typeof patch>

export function parseOwnerCreate(body: unknown): { ok: true; value: OwnerCreate } | { ok: false; error: string } {
  const r = create.safeParse(body)
  return r.success ? { ok: true, value: r.data } : { ok: false, error: 'Невалидни данни (нужно е име)' }
}

export function parseOwnerPatch(body: unknown): { ok: true; value: OwnerPatch } | { ok: false; error: string } {
  const r = patch.safeParse(body)
  if (!r.success) return { ok: false, error: 'Невалидни данни' }
  if (Object.keys(r.data).length === 0) return { ok: false, error: 'Няма промяна' }
  return { ok: true, value: r.data }
}

/** Колоните за базата. Смяната на етап обновява stage_changed_at; телефонът винаги се нормализира. */
export function ownerColumns(p: OwnerPatch | OwnerCreate, now: string): Record<string, unknown> {
  const c: Record<string, unknown> = {}
  if (p.name !== undefined) c.name = p.name
  if (p.email !== undefined) c.email = p.email
  if (p.company !== undefined) c.company = p.company
  if (p.eik !== undefined) c.eik = p.eik
  if (p.propertyType !== undefined) c.property_type = p.propertyType
  if (p.location !== undefined) c.location = p.location
  if (p.propertiesCount !== undefined) c.properties_count = p.propertiesCount
  if (p.phone !== undefined) { c.phone = p.phone; c.phone_norm = normalizePhone(p.phone) }
  if (p.stage !== undefined) { c.stage = p.stage; c.stage_changed_at = now }
  return c
}

/** Лийд от сайта или рекламата: полетата идват по етикет от WordPress. */
const lead = z.object({
  name: str(200).default(''),
  phone: str(40).default(''),
  email: str(200).default(''),
  location: str(200).default(''),
  propertyType: str(200).default(''),
  propertiesCount: z.coerce.number().int().min(1).max(500).nullable().optional(),
  message: str(2000).default(''),
  source: z.enum(['site', 'meta']).default('site'),
})
export type OwnerLead = z.infer<typeof lead>

export function parseOwnerLead(body: unknown): { ok: true; value: OwnerLead } | { ok: false; error: string } {
  const r = lead.safeParse(body)
  if (!r.success) return { ok: false, error: 'Невалиден лийд' }
  // Имейлът от формата идва с удебелени стойности (* Иван *): махаме звездичките.
  const clean = (v: string) => v.replace(/\*/g, '').replace(/\s+/g, ' ').trim()
  const d = r.data
  const value: OwnerLead = { ...d, name: clean(d.name), phone: clean(d.phone), email: clean(d.email), location: clean(d.location), propertyType: clean(d.propertyType), message: d.message.trim() }
  if (!normalizePhone(value.phone) && !value.email) return { ok: false, error: 'Нужен е телефон или имейл' }
  return { ok: true, value }
}
