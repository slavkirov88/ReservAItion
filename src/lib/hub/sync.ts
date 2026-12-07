import { parseExternalFeed, type ExternalEvent } from './ical-import'
import type { Channel } from './types'

export const FAIL_ALERT_AT = 3
export const EMPTY_ACCEPT_AFTER = 3

export interface LinkRow { id: string; property_id: string; channel: Channel; url: string; fail_count: number }
export interface StoredBlock { uid: string; start_date: string; end_date: string; removed_at: string | null }

export interface SyncDeps {
  fetchText(url: string): Promise<string>
  loadBlocks(link: LinkRow): Promise<StoredBlock[]>
  saveResult(link: LinkRow, r: { upserts: ExternalEvent[]; removedUids: string[] }): Promise<void>
  /** записва неуспех и връща новия брой поредни неуспехи */
  markFailure(link: LinkRow, reason: string): Promise<number>
  notify(message: string): Promise<void>
}

export type SyncOutcome =
  | { status: 'ok'; added: number; changed: number; removed: number }
  | { status: 'failed'; reason: string; failCount: number }

async function fail(link: LinkRow, deps: SyncDeps, reason: string): Promise<SyncOutcome> {
  const failCount = await deps.markFailure(link, reason)
  if (failCount === FAIL_ALERT_AT) {
    await deps.notify(`Календарът ${link.channel} не се тегли от ${failCount} опита (≈30 мин): ${reason}. Пазя последните добри данни.`)
  }
  return { status: 'failed', reason, failCount }
}

export async function syncLink(link: LinkRow, deps: SyncDeps, today: string): Promise<SyncOutcome> {
  let events: ExternalEvent[]
  try {
    events = parseExternalFeed(await deps.fetchText(link.url))
  } catch (e) {
    return fail(link, deps, e instanceof Error ? e.message : String(e))
  }

  const stored = await deps.loadBlocks(link)
  const active = stored.filter(b => !b.removed_at && b.end_date >= today)

  // Празен отговор при известни бъдещи блокове: вероятно грешка на платформата.
  if (events.length === 0 && active.length > 0 && link.fail_count + 1 < EMPTY_ACCEPT_AFTER) {
    return fail(link, deps, 'празен календар при съществуващи резервации')
  }

  const byUid = new Map(stored.map(b => [b.uid, b]))
  const upserts = events.filter(e => {
    const s = byUid.get(e.uid)
    return !s || !!s.removed_at || s.start_date !== e.start || s.end_date !== e.end
  })
  const seen = new Set(events.map(e => e.uid))
  const removedUids = active.filter(b => !seen.has(b.uid)).map(b => b.uid)

  try {
    await deps.saveResult(link, { upserts, removedUids })
  } catch (e) {
    return fail(link, deps, 'грешка при запис: ' + (e instanceof Error ? e.message : String(e)))
  }
  return {
    status: 'ok',
    added: upserts.filter(e => !byUid.has(e.uid)).length,
    changed: upserts.filter(e => byUid.has(e.uid)).length,
    removed: removedUids.length,
  }
}
