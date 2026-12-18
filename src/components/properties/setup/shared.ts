import { useSyncExternalStore } from 'react'

export type ChannelLink = { channel: 'booking' | 'airbnb'; url: string; last_ok_at: string | null; fail_count: number; last_error: string | null }
export type Prop = {
  id: string; name: string; group_label: string | null; ical_key: string; channel_links: ChannelLink[]
  ownerName: string | null; ownerId: string | null; owner?: { id: string; name: string; phone: string; stage: string } | null; nightlyRate: number | null; weekendRate: number | null; cleaningFee: number | null
  minStay: number | null; managementFeePct: number | null; bookingCommissionPct: number | null; propertyNotes: string | null
  city: string | null; building: string | null; capacityGuests: number | null
  petsAllowed: boolean; petFee: number | null; petFeeMode: 'stay' | 'night'
  estiEnabled: boolean; estiFloor: string | null; estiRoom: string | null; estiUin: string | null
  /** Коя банкова сметка от Профила се праща за капаро. */
  depositAccount: 'main' | 'alt'
  /** Код за плащане (номер на апартамента); празно = взема се от името. */
  paymentCode: string | null
  seasonRates: { seasonId: string; nightlyRate: number; weekendRate: number | null }[]
}
export type Season = { id: string; name: string; startDate: string; endDate: string; extra?: { id: string; startDate: string; endDate: string }[] }
export type ShareLink = { id: string; token: string; kind: 'cleaner' | 'owner'; label: string; property_ids: string[]; group_label: string | null }

export const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

export async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

export function copyText(text: string): Promise<boolean> {
  return navigator.clipboard.writeText(text).then(() => true, () => false)
}

/** Изпраща JSON; връща null при успех или текст на грешката. */
export async function sendJson(url: string, method: 'POST' | 'PUT' | 'PATCH', body: unknown): Promise<string | null> {
  try {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return r.ok ? null : await errorOf(r)
  } catch {
    return 'Грешка при връзката'
  }
}

const noopSubscribe = () => () => {}
/** window.location.origin без setState в ефект; на сървъра е празен низ. */
export function useOrigin(): string {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => '')
}

/** Личният линк на госта за резервация (създава се при нужда); null при грешка. */
export async function fetchGuestLink(reservationId: string): Promise<string | null> {
  try {
    const r = await fetch(`/api/hub/reservations/${encodeURIComponent(reservationId)}/guest-link`, { method: 'POST' })
    if (!r.ok) return null
    const d = await r.json() as { token?: string }
    return d.token ? `${window.location.origin}/g/${d.token}` : null
  } catch { return null }
}
