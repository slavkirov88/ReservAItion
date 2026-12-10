import { UNTRANSLATED_KEYS, contentFromDb, type GuestContent } from './guest-page-content'

/** Функция, която праща заявка към модел и връща текста на отговора. Инжектира се, за да се тества без мрежа. */
export type Complete = (system: string, user: string) => Promise<string>

const SYSTEM = [
  'You translate short property-rental guest information from Bulgarian to English.',
  'You get a JSON object. Return ONLY a JSON object with exactly the same keys and structure, with every string value translated into natural, friendly English.',
  'Keep numbers, times, codes, names and brand names unchanged. Do not add or remove items. Do not add explanations.',
].join(' ')

function isEmpty(c: GuestContent): boolean {
  return Object.entries(c).every(([k, v]) => (k === 'faq' ? (v as unknown[]).length === 0 : v === ''))
}

/** Превежда съдържанието на английски; Wi-Fi и телефонът се копират. Хвърля грешка, ако отговорът не е валиден. */
export async function translateContent(content: GuestContent, complete: Complete): Promise<GuestContent> {
  if (isEmpty(content)) return contentFromDb({})
  const payload: Record<string, unknown> = { ...content }
  for (const k of UNTRANSLATED_KEYS) delete payload[k]
  const answer = await complete(SYSTEM, JSON.stringify(payload))
  const start = answer.indexOf('{')
  const end = answer.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('Преводът не върна JSON')
  let parsed: unknown
  try { parsed = JSON.parse(answer.slice(start, end + 1)) } catch { throw new Error('Преводът не върна валиден JSON') }
  const translated = contentFromDb({ ...(parsed as object), wifiName: content.wifiName, wifiPassword: content.wifiPassword, phone: content.phone, mapUrl: content.mapUrl })
  // Брой въпроси и отговори трябва да съвпада, иначе преводът е неизползваем
  if (translated.faq.length !== content.faq.length) throw new Error('Преводът промени броя на въпросите')
  return translated
}

/** Превежда плосък обект с низове на английски, със същите ключове. Празните се пропускат. Хвърля при невалиден отговор. */
export async function translateTexts<K extends string>(texts: Record<K, string>, complete: Complete): Promise<Record<K, string>> {
  const keys = Object.keys(texts) as K[]
  const out = {} as Record<K, string>
  const todo: Partial<Record<K, string>> = {}
  for (const k of keys) {
    const v = texts[k].trim()
    out[k] = ''
    if (v) todo[k] = v
  }
  if (Object.keys(todo).length === 0) return out
  const answer = await complete(SYSTEM, JSON.stringify(todo))
  const start = answer.indexOf('{')
  const end = answer.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('Преводът не върна JSON')
  let parsed: Record<string, unknown>
  try { parsed = JSON.parse(answer.slice(start, end + 1)) } catch { throw new Error('Преводът не върна валиден JSON') }
  for (const k of Object.keys(todo) as K[]) {
    const v = parsed[k]
    if (typeof v !== 'string' || !v.trim()) throw new Error('Преводът пропусна текст')
    out[k] = v.trim()
  }
  return out
}
