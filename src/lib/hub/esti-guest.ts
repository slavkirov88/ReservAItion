import { z } from 'zod'

// ISO 3166-1 alpha-2 + XK (Косово), само държавите от списъка на ЕСТИ. Гражданството се пази като код, името се показва на езика на госта.
export const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR ST SV SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG ' +
  'UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ')
const COUNTRY_SET = new Set(COUNTRY_CODES)

/** Името на държавата на даден език; при непознат код връща кода. */
export function countryName(code: string, lang: 'bg' | 'en'): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

export type DocType = 'passport' | 'id_card'
export interface EstiPerson {
  firstName: string
  lastName: string
  birthDate: string // YYYY-MM-DD
  sex: 'M' | 'F'
  citizenship: string // ISO alpha-2, 'BG' = българин
  egn: string | null // ЕГН, само за българи
  docType: DocType | null
  docNumber: string | null
}

export const MAX_ESTI_PERSONS = 20
const LATIN = /^[\p{Script=Latin}\p{M}' .-]+$/u
const CYRILLIC = /^[\p{Script=Cyrillic}\p{M}' .-]+$/u

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const EGN_WEIGHTS = [2, 4, 8, 5, 10, 9, 7, 3, 6]

/** Дата на раждане и пол от ЕГН; null ако ЕГН е невалидно (дължина, контролна цифра или дата). */
export function egnInfo(egn: string): { birthDate: string; sex: 'M' | 'F' } | null {
  if (!/^\d{10}$/.test(egn)) return null
  const d = egn.split('').map(Number)
  const check = (EGN_WEIGHTS.reduce((s, w, i) => s + w * d[i], 0) % 11) % 10
  if (check !== d[9]) return null
  let year = 1900 + d[0] * 10 + d[1]
  let month = d[2] * 10 + d[3]
  if (month > 40) { month -= 40; year += 100 } else if (month > 20) { month -= 20; year -= 100 }
  const birthDate = `${year}-${String(month).padStart(2, '0')}-${egn.slice(4, 6)}`
  if (!validDate(birthDate)) return null
  return { birthDate, sex: d[8] % 2 === 0 ? 'M' : 'F' }
}

const name = z.string().trim().min(1, 'required').max(150, 'too_long')

const personSchema = z.object({
  firstName: name,
  lastName: name,
  birthDate: z.string().refine(validDate, 'bad_date'),
  sex: z.enum(['M', 'F'], { error: 'required' }),
  citizenship: z.string().trim().toUpperCase().refine((c) => COUNTRY_SET.has(c), 'bad_country'),
  egn: z.string().trim().nullish(),
  docType: z.enum(['passport', 'id_card']).nullish(),
  docNumber: z.string().trim().max(20, 'too_long').nullish(),
}).superRefine((p, ctx) => {
  const today = new Date().toISOString().slice(0, 10)
  if (validDate(p.birthDate) && (p.birthDate < '1900-01-01' || p.birthDate > today)) {
    ctx.addIssue({ code: 'custom', path: ['birthDate'], message: 'bad_date' })
  }
  const script = p.citizenship === 'BG' ? CYRILLIC : LATIN
  const scriptMsg = p.citizenship === 'BG' ? 'cyrillic' : 'latin'
  if (p.firstName && !script.test(p.firstName)) ctx.addIssue({ code: 'custom', path: ['firstName'], message: scriptMsg })
  if (p.lastName && !script.test(p.lastName)) ctx.addIssue({ code: 'custom', path: ['lastName'], message: scriptMsg })
  if (p.citizenship === 'BG') {
    // ЕГН е задължително за българите и трябва да съвпада с датата на раждане и пола.
    const info = p.egn ? egnInfo(p.egn) : null
    if (!p.egn) ctx.addIssue({ code: 'custom', path: ['egn'], message: 'required' })
    else if (!info) ctx.addIssue({ code: 'custom', path: ['egn'], message: 'bad_egn' })
    else if (info.birthDate !== p.birthDate || info.sex !== p.sex) ctx.addIssue({ code: 'custom', path: ['egn'], message: 'egn_mismatch' })
  } else {
    if (!p.docType) ctx.addIssue({ code: 'custom', path: ['docType'], message: 'required' })
    if (!p.docNumber) ctx.addIssue({ code: 'custom', path: ['docNumber'], message: 'required' })
    else if (!/^[A-Za-z0-9-]+$/.test(p.docNumber.replace(/\s+/g, ''))) ctx.addIssue({ code: 'custom', path: ['docNumber'], message: 'bad_doc' })
  }
}).transform((p): EstiPerson => ({
  firstName: p.firstName.replace(/\s+/g, ' '),
  lastName: p.lastName.replace(/\s+/g, ' '),
  birthDate: p.birthDate,
  sex: p.sex,
  citizenship: p.citizenship,
  egn: p.citizenship === 'BG' ? (p.egn ?? null) : null,
  docType: p.citizenship === 'BG' ? null : (p.docType ?? null),
  docNumber: p.citizenship === 'BG' ? null : (p.docNumber ?? '').replace(/\s+/g, '').toUpperCase(),
}))

const submissionSchema = z.object({
  persons: z.array(personSchema).min(1, 'no_persons').max(MAX_ESTI_PERSONS, 'too_many'),
})

export type EstiErrorCode = 'required' | 'too_long' | 'bad_date' | 'bad_country' | 'latin' | 'cyrillic' | 'bad_doc' | 'bad_egn' | 'egn_mismatch' | 'no_persons' | 'too_many' | 'invalid'
export interface EstiFieldError { person: number | null; field: string | null; code: EstiErrorCode }

const KNOWN = new Set<string>(['required', 'too_long', 'bad_date', 'bad_country', 'latin', 'cyrillic', 'bad_doc', 'bad_egn', 'egn_mismatch', 'no_persons', 'too_many'])

/** Проверява изпратените гости. Грешките са кодове, текстът се избира според езика. */
export function parseEstiSubmission(body: unknown):
  { ok: true; persons: EstiPerson[] } | { ok: false; errors: EstiFieldError[] } {
  const r = submissionSchema.safeParse(body)
  if (r.success) return { ok: true, persons: r.data.persons }
  const errors = r.error.issues.map((i): EstiFieldError => {
    const [, idx, field] = i.path
    return {
      person: typeof idx === 'number' ? idx : null,
      field: typeof field === 'string' ? field : null,
      code: (KNOWN.has(i.message) ? i.message : 'invalid') as EstiErrorCode,
    }
  })
  return { ok: false, errors }
}

export const ESTI_ERROR_TEXT: Record<'bg' | 'en', Record<EstiErrorCode, string>> = {
  bg: {
    required: 'Задължително поле', too_long: 'Твърде дълго', bad_date: 'Невалидна дата', bad_country: 'Изберете държава',
    latin: 'Пишете на латиница, както е в документа', cyrillic: 'Пишете на кирилица, както е в личната карта',
    bad_doc: 'Само букви и цифри', bad_egn: 'Невалидно ЕГН', egn_mismatch: 'ЕГН не съвпада с датата на раждане или пола', no_persons: 'Добавете поне един гост', too_many: 'Най-много 20 гости', invalid: 'Невалидни данни',
  },
  en: {
    required: 'Required', too_long: 'Too long', bad_date: 'Invalid date', bad_country: 'Choose a country',
    latin: 'Use Latin letters, as in the document', cyrillic: 'Use Cyrillic, as in the ID card',
    bad_doc: 'Letters and digits only', bad_egn: 'Invalid personal number (EGN)', egn_mismatch: 'EGN does not match the date of birth or sex', no_persons: 'Add at least one guest', too_many: 'At most 20 guests', invalid: 'Invalid data',
  },
}

/** Колоните в esti_guests. */
export const ESTI_GUEST_COLUMNS = 'id, position, first_name, last_name, birth_date, sex, citizenship, egn, doc_type, doc_number, exported_at'

export function personToRow(p: EstiPerson, position: number) {
  return {
    position, first_name: p.firstName, last_name: p.lastName, birth_date: p.birthDate, sex: p.sex,
    citizenship: p.citizenship, egn: p.egn, doc_type: p.docType, doc_number: p.docNumber,
  }
}

export function personFromRow(r: Record<string, unknown>): EstiPerson {
  return {
    firstName: String(r.first_name ?? ''), lastName: String(r.last_name ?? ''), birthDate: String(r.birth_date ?? '').slice(0, 10),
    sex: r.sex === 'F' ? 'F' : 'M', citizenship: String(r.citizenship ?? 'BG'),
    egn: r.egn == null ? null : String(r.egn),
    docType: r.doc_type === 'passport' || r.doc_type === 'id_card' ? r.doc_type : null,
    docNumber: r.doc_number == null ? null : String(r.doc_number),
  }
}

/** Държавите за формата: България отгоре, останалите по азбучен ред на езика на госта. */
export function countryOptions(lang: 'bg' | 'en'): { code: string; name: string }[] {
  const rest = COUNTRY_CODES.filter(c => c !== 'BG').map(c => ({ code: c, name: countryName(c, lang) }))
  rest.sort((a, b) => a.name.localeCompare(b.name, lang))
  return [{ code: 'BG', name: countryName('BG', lang) }, ...rest]
}

export function monthNames(lang: 'bg' | 'en'): string[] {
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2000, i, 15)).toLocaleString(lang === 'bg' ? 'bg-BG' : 'en-GB', { month: 'long', timeZone: 'UTC' }))
}
