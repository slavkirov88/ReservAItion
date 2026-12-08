import type { PricingSeason } from '@/lib/hub/pricing'
import type { QuoteProperty } from '@/lib/hub/reservation-quote'

export interface HubProperty extends QuoteProperty {
  id: string
  name: string
  city: string | null
}
export interface ActionContext {
  properties: HubProperty[]
  seasons: PricingSeason[]
  today: string
}

export async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}
