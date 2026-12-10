import { addDays, nightsBetween } from './dates'
import type { FaqItem, GuestContent } from './guest-page-content'

export type GuestLang = 'bg' | 'en'

export interface GuestViewInput {
  status: string
  checkIn: string
  checkOut: string
  guestName: string
  propertyName: string
  place: string | null
  total: number | null
  paid: number | null
  holdExpiresAt: string | null
  content: GuestContent
  contentEn: GuestContent
  lang: GuestLang
  today: string
  /** ЕСТИ: required - имотът е с ЕСТИ; cleared - гостът е изпратил регистрацията или Slav е отключил. */
  esti?: { required: boolean; cleared: boolean }
}

export interface GuestView {
  state: 'ok'
  lang: GuestLang
  firstName: string
  propertyName: string
  place: string | null
  checkIn: string
  checkOut: string
  nights: number
  confirmed: boolean
  holdUntil: string | null
  money: { total: number; paid: number; left: number } | null
  phone: string
  /** Само за потвърдена резервация. */
  info: { checkInTime: string; checkOutTime: string; address: string; mapUrl: string; rules: string; checkOutInfo: string; faq: FaqItem[] } | null
  /** 'shown' - в прозореца; 'later' - потвърдена, но още рано; 'register' - в прозореца, но чака ЕСТИ регистрация; 'none' - не е потвърдена. */
  accessState: 'shown' | 'later' | 'register' | 'none'
  /** Показва се формата за ЕСТИ регистрация (потвърдена резервация в имот с ЕСТИ). */
  registration: { required: boolean; cleared: boolean } | null
  access: { entrance: string; wifiName: string; wifiPassword: string; parking: string } | null
}
export type GuestPageModel = GuestView | { state: 'inactive' }

const round = (n: number) => Math.round(n * 100) / 100

/** Чисто изчисление на това, което гостът има право да види. Скритото никога не излиза от тук. */
export function buildGuestView(i: GuestViewInput): GuestPageModel {
  if ((i.status !== 'hold' && i.status !== 'confirmed') || i.today > i.checkOut) return { state: 'inactive' }
  const confirmed = i.status === 'confirmed'
  const pick = <K extends keyof GuestContent>(k: K): GuestContent[K] => {
    if (i.lang === 'en') {
      const en = i.contentEn[k]
      if (Array.isArray(en) ? en.length > 0 && en.length === (i.content[k] as unknown[]).length : en !== '') return en
    }
    return i.content[k]
  }
  const inWindow = confirmed && i.today >= addDays(i.checkIn, -1)
  const estiBlocks = !!i.esti?.required && !i.esti.cleared
  const showAccess = inWindow && !estiBlocks
  const paid = i.paid ?? 0
  return {
    state: 'ok',
    lang: i.lang,
    firstName: i.guestName.trim().split(/\s+/)[0] ?? '',
    propertyName: i.propertyName,
    place: i.place,
    checkIn: i.checkIn,
    checkOut: i.checkOut,
    nights: nightsBetween(i.checkIn, i.checkOut),
    confirmed,
    holdUntil: !confirmed && i.holdExpiresAt ? i.holdExpiresAt : null,
    money: i.total == null ? null : { total: i.total, paid, left: Math.max(0, round(i.total - paid)) },
    phone: i.content.phone,
    info: confirmed ? {
      checkInTime: pick('checkInTime'), checkOutTime: pick('checkOutTime'), address: pick('address'), mapUrl: i.content.mapUrl,
      rules: pick('rules'), checkOutInfo: pick('checkOutInfo'), faq: pick('faq'),
    } : null,
    accessState: !confirmed ? 'none' : !inWindow ? 'later' : estiBlocks ? 'register' : 'shown',
    registration: confirmed && i.esti?.required ? { required: true, cleared: i.esti.cleared } : null,
    access: showAccess ? {
      entrance: pick('entrance'), wifiName: i.content.wifiName, wifiPassword: i.content.wifiPassword, parking: pick('parking'),
    } : null,
  }
}

/** ?lang=bg|en има предимство, иначе по Accept-Language; по подразбиране български. */
export function chooseLang(param: string | undefined, acceptLanguage: string | null): GuestLang {
  if (param === 'bg' || param === 'en') return param
  const first = (acceptLanguage ?? '').split(',')[0]?.trim().toLowerCase() ?? ''
  return first === '' || first.startsWith('bg') ? 'bg' : 'en'
}
