import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { countryName, type EstiPerson } from './esti-guest'
import { ESTI_COUNTRIES } from './esti-countries'
import { ESTI_TEMPLATE_V4 } from './esti-template-v4'

// Формат: официалният образец на ЕСТИ v4.0. УИН се пише в лист „МН“ (A6), гостите в лист „Регистър“ от ред 2.
// Проверено с качване в ЕСТИ на 10.12.2026.

export const estiCountry = (code: string) => ESTI_COUNTRIES[code] ?? countryName(code, 'bg')

export interface EstiExportRow {
  regNo: number // пореден номер на регистрацията, уникален
  person: EstiPerson
  checkIn: string // YYYY-MM-DD
  checkOut: string
  floor: string | null
  room: string | null
  pricePerNight: number // средна цена на нощувка за този гост
}

/** Дни от 30.12.1899: така Excel пази датите. */
export function excelSerial(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5)
}

/** Нощувки, както ги брои формулата в образеца: поне 1. */
export function estiNights(checkIn: string, checkOut: string): number {
  return Math.max(1, excelSerial(checkOut) - excelSerial(checkIn))
}

/** Клетка в лист „Регистър“: колона, стил от образеца и стойност. */
export type EstiCell = { col: string; style: number } & ({ text: string } | { num: number })

// Стилове на колоните в образеца: 19 число, 20 текст, 21 общ, 22 цена, 42 дата (yyyy/mm/dd).
export function estiCells(r: EstiExportRow): EstiCell[] {
  const p = r.person
  const out: EstiCell[] = []
  const text = (col: string, style: number, v: string | null | undefined) => { if (v) out.push({ col, style, text: v }) }
  const num = (col: string, style: number, v: number) => out.push({ col, style, num: v })
  num('A', 19, r.regNo)
  num('B', 42, excelSerial(r.checkIn)) // дата на регистрация = пристигане
  text('D', 20, p.egn)
  text('E', 20, p.firstName)
  text('G', 20, p.lastName)
  num('H', 42, excelSerial(p.birthDate))
  text('I', 21, p.sex === 'F' ? 'Жена' : 'Мъж')
  text('J', 21, p.docType === 'passport' ? 'Паспорт' : p.docType === 'id_card' ? 'Лична карта' : null)
  text('K', 20, p.docNumber)
  text('L', 21, estiCountry(p.citizenship))
  if (r.floor != null && /^-?\d{1,3}$/.test(r.floor.trim())) num('M', 19, Number(r.floor.trim()))
  text('N', 20, r.room?.trim())
  num('O', 42, excelSerial(r.checkIn))
  num('Q', 42, excelSerial(r.checkOut))
  text('T', 21, 'Не') // туристически пакет
  num('U', 22, Math.round(Math.max(0, r.pricePerNight) * 100) / 100)
  text('V', 21, 'Не') // анулирана
  return out
}

// ---------- .xlsx: образецът се разархивира, сменят се три части и се архивира отново ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Zip с deflate, както го записва Excel. */
export function zipFiles(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const crc = crc32(f.data)
    const comp = new Uint8Array(deflateRawSync(f.data))
    const local = new Uint8Array(30 + name.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0, true)
    lv.setUint16(8, 8, true) // deflate
    lv.setUint16(10, 0, true)
    lv.setUint16(12, 0x21, true) // 01.01.1980
    lv.setUint32(14, crc, true)
    lv.setUint32(18, comp.length, true)
    lv.setUint32(22, f.data.length, true)
    lv.setUint16(26, name.length, true)
    lv.setUint16(28, 0, true)
    local.set(name, 30)
    const central = new Uint8Array(46 + name.length)
    const cv = new DataView(central.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0, true)
    cv.setUint16(10, 8, true)
    cv.setUint16(12, 0, true)
    cv.setUint16(14, 0x21, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, comp.length, true)
    cv.setUint32(24, f.data.length, true)
    cv.setUint16(28, name.length, true)
    cv.setUint32(42, offset, true)
    central.set(name, 46)
    locals.push(local, comp)
    centrals.push(central)
    offset += local.length + comp.length
  }
  const centralSize = centrals.reduce((s, c) => s + c.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)
  const parts = [...locals, ...centrals, end]
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let pos = 0
  for (const p of parts) { out.set(p, pos); pos += p.length }
  return out
}

/** Частите на zip архив в реда им (централната директория). */
export function unzipFiles(zip: Uint8Array): { name: string; data: Uint8Array }[] {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  let end = zip.length - 22
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('zip: няма край на архива')
  const count = v.getUint16(end + 10, true)
  let pos = v.getUint32(end + 16, true)
  const dec = new TextDecoder()
  const out: { name: string; data: Uint8Array }[] = []
  for (let i = 0; i < count; i++) {
    if (v.getUint32(pos, true) !== 0x02014b50) throw new Error('zip: повреден архив')
    const method = v.getUint16(pos + 10, true)
    const compSize = v.getUint32(pos + 20, true)
    const nameLen = v.getUint16(pos + 28, true)
    const extraLen = v.getUint16(pos + 30, true)
    const commentLen = v.getUint16(pos + 32, true)
    const localOff = v.getUint32(pos + 42, true)
    const name = dec.decode(zip.subarray(pos + 46, pos + 46 + nameLen))
    const dataOff = localOff + 30 + v.getUint16(localOff + 26, true) + v.getUint16(localOff + 28, true)
    const raw = zip.subarray(dataOff, dataOff + compSize)
    out.push({ name, data: method === 8 ? new Uint8Array(inflateRawSync(raw)) : new Uint8Array(raw) })
    pos += 46 + nameLen + extraLen + commentLen
  }
  return out
}

const xmlEscape = (s: string) => s
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const MN_SHEET = 'xl/worksheets/sheet1.xml' // „МН“
const REGISTER_SHEET = 'xl/worksheets/sheet2.xml' // „Регистър“
const STRINGS = 'xl/sharedStrings.xml'
/** Редовете 2..2033 в образеца имат формулата за нощувки в колона S. */
export const ESTI_MAX_ROWS = 2032

let templateCache: { name: string; data: Uint8Array }[] | null = null
function template() {
  templateCache ??= unzipFiles(new Uint8Array(Buffer.from(ESTI_TEMPLATE_V4, 'base64')))
  return templateCache
}

/** Файлът за качване: образецът v4.0 с УИН на мястото за настаняване и гостите. */
export function buildEstiFile(uin: string, rows: EstiExportRow[]): Uint8Array {
  if (!uin.trim()) throw new Error('Липсва УИН на мястото за настаняване')
  if (rows.length > ESTI_MAX_ROWS) throw new Error(`Най-много ${ESTI_MAX_ROWS} гости в един файл`)
  const dec = new TextDecoder()
  const enc = new TextEncoder()
  const files = template().map(f => ({ ...f }))
  const get = (name: string) => {
    const f = files.find(x => x.name === name)
    if (!f) throw new Error(`Образецът на ЕСТИ няма ${name}`)
    return f
  }

  // Новите текстове се добавят след тези на образеца.
  const sstFile = get(STRINGS)
  let sst = dec.decode(sstFile.data)
  const m = sst.match(/count="(\d+)" uniqueCount="(\d+)"/)
  if (!m) throw new Error('Образецът на ЕСТИ: sharedStrings без брой')
  const base = Number(m[2])
  const added: string[] = []
  const addedIndex = new Map<string, number>()
  let uses = 0
  const sid = (t: string) => {
    uses++
    let i = addedIndex.get(t)
    if (i === undefined) { i = base + added.length; added.push(t); addedIndex.set(t, i) }
    return i
  }
  const cellXml = (ref: string, c: EstiCell) => 'text' in c
    ? `<c r="${ref}" s="${c.style}" t="s"><v>${sid(c.text)}</v></c>`
    : `<c r="${ref}" s="${c.style}"><v>${c.num}</v></c>`

  // МН: УИН в A6.
  const mnFile = get(MN_SHEET)
  const mn = dec.decode(mnFile.data)
  if (!mn.includes('<c r="A6" s="25"/>')) throw new Error('Образецът на ЕСТИ: липсва клетка A6 в „МН“')
  mnFile.data = enc.encode(mn.replace('<c r="A6" s="25"/>', cellXml('A6', { col: 'A', style: 25, text: uin.trim() })))

  // Регистър: клетките A..R преди формулата в S, T..V след нея. Формулата остава, с изчислена стойност.
  const regFile = get(REGISTER_SHEET)
  let reg = dec.decode(regFile.data)
  rows.forEach((row, i) => {
    const n = i + 2
    const re = new RegExp(`(<row r="${n}" [^>]*>)(<c r="S${n}"[^>]*>.*?</c>)(</row>)`)
    const found = reg.match(re)
    if (!found) throw new Error(`Образецът на ЕСТИ: няма ред ${n}`)
    const cells = estiCells(row)
    const before = cells.filter(c => c.col < 'S').map(c => cellXml(`${c.col}${n}`, c)).join('')
    const after = cells.filter(c => c.col > 'S').map(c => cellXml(`${c.col}${n}`, c)).join('')
    const nights = estiNights(row.checkIn, row.checkOut)
    const formula = found[2].replace(' t="str"', '').replace('<v/>', `<v>${nights}</v>`)
    reg = reg.replace(re, () => `${found[1]}${before}${formula}${after}${found[3]}`)
  })
  regFile.data = enc.encode(reg)

  sst = sst.replace(/count="\d+" uniqueCount="\d+"/, `count="${Number(m[1]) + uses}" uniqueCount="${base + added.length}"`)
    .replace('</sst>', added.map(t => `<si><t xml:space="preserve">${xmlEscape(t)}</t></si>`).join('') + '</sst>')
  sstFile.data = enc.encode(sst)

  return zipFiles(files)
}
