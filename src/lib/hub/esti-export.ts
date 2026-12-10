import { deflateRawSync } from 'node:zlib'
import { countryName, type EstiPerson } from './esti-guest'
import { ESTI_TEMPLATE } from './esti-template'

// Формат на шаблона, свален от ЕСТИ (Registrations.xlsx, лист „Records“). Ако ЕСТИ поиска друго, се сменя само тук.
export const ESTI_HEADERS = [
  'Дата на пристигане', 'Дата на отпътуване', 'Гражданство', 'ЕГН/ЛНЧ', 'Лично име', 'Презиме', 'Фамилия',
  'Етаж', 'Стая', 'Вид документ', 'Номер на документ',
] as const

/** Където ЕСТИ пише държавата различно от Intl. Попълва се след тестово качване. */
const ESTI_COUNTRY_FIX: Record<string, string> = {}

export const estiCountry = (code: string) => ESTI_COUNTRY_FIX[code] ?? countryName(code, 'bg')

export interface EstiExportRow {
  person: EstiPerson
  checkIn: string // YYYY-MM-DD
  checkOut: string
  floor: string | null
  room: string | null
}

/** Клетка: текст, число или дата (YYYY-MM-DD, записва се като истинска дата в Excel без час). */
export type EstiCell = string | { num: number } | { date: string }

/** Дни от 30.12.1899: така Excel пази датите. */
export function excelSerial(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5)
}

const numOrText = (v: string | null): EstiCell => (v == null ? '' : /^\d{1,6}$/.test(v) ? { num: Number(v) } : v)

export function estiCells(r: EstiExportRow): EstiCell[] {
  const p = r.person
  return [
    { date: r.checkIn },
    { date: r.checkOut },
    estiCountry(p.citizenship),
    '',
    p.firstName,
    '',
    p.lastName,
    numOrText(r.floor),
    numOrText(r.room),
    p.docType === 'passport' ? 'Паспорт' : p.docType === 'id_card' ? 'Лична карта' : '',
    p.docNumber ?? '',
  ]
}

// ---------- .xlsx по шаблона на ЕСТИ: zip с deflate + части от Registrations.xlsx ----------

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

const xmlEscape = (s: string) => s
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function colName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** Лист „Records“ като в шаблона: първият ред е заглавие (стил 1), текстът е в sharedStrings, датите са числа със стил 2. */
export function buildXlsx(rows: EstiCell[][]): Uint8Array {
  const T = ESTI_TEMPLATE
  const strings: string[] = []
  const index = new Map<string, number>()
  const sid = (v: string) => {
    let i = index.get(v)
    if (i === undefined) { i = strings.length; strings.push(v); index.set(v, i) }
    return i
  }
  const width = Math.max(1, ...rows.map(r => r.length))
  const sheetRows = rows.map((r, ri) => {
    const cells = r.map((v, ci) => {
      const ref = `${colName(ci)}${ri + 1}`
      if (typeof v === 'string') {
        if (v === '') return ''
        return `<c r="${ref}"${ri === 0 ? ' s="1"' : ''} t="s"><v>${sid(v)}</v></c>`
      }
      if ('date' in v) return `<c r="${ref}" s="2"><v>${excelSerial(v.date)}</v></c>`
      return `<c r="${ref}"><v>${v.num}</v></c>`
    }).join('')
    return `<row r="${ri + 1}" spans="1:${width}">${cells}</row>`
  }).join('')
  const sheet = T.sheetHead
    + `<dimension ref="A1:${colName(width - 1)}${Math.max(1, rows.length)}"/>`
    + T.sheetViews + `<sheetData>${sheetRows}</sheetData>` + T.sheetTail
  const sst = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">`
    + strings.map(s => `<si><t xml:space="preserve">${xmlEscape(s)}</t></si>`).join('') + '</sst>'
  const enc = new TextEncoder()
  // Редът на частите е като в шаблона.
  const files: [string, string][] = [
    ['[Content_Types].xml', T.contentTypes],
    ['_rels/.rels', T.rels],
    ['xl/workbook.xml', T.workbook],
    ['xl/_rels/workbook.xml.rels', T.workbookRels],
    ['xl/worksheets/sheet1.xml', sheet],
    ['xl/theme/theme1.xml', T.theme],
    ['xl/styles.xml', T.styles],
    ['xl/sharedStrings.xml', sst],
    ['docProps/core.xml', T.core],
    ['docProps/app.xml', T.app],
  ]
  return zipFiles(files.map(([name, xml]) => ({ name, data: enc.encode(xml) })))
}

export function buildEstiFile(rows: EstiExportRow[]): Uint8Array {
  return buildXlsx([[...ESTI_HEADERS], ...rows.map(estiCells)])
}
