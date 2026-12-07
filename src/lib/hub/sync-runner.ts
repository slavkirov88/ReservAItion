import type { SupabaseClient } from '@supabase/supabase-js'
import { sendTelegram } from '../lead-notify'
import { todayInSofia } from './dates'
import { findConflicts, conflictMessage } from './conflicts'
import { loadOccupancy } from './occupancy-store'
import { isAllowedFeedUrl, MAX_FEED_BYTES } from './feed-url'
import { syncLink, type LinkRow, type SyncDeps } from './sync'

const MAX_REDIRECTS = 3

async function readCapped(res: Response): Promise<string> {
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_FEED_BYTES) throw new Error('календарът е твърде голям')
  if (!res.body) return ''
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_FEED_BYTES) {
      await reader.cancel().catch(() => {})
      throw new Error('календарът е твърде голям')
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

async function fetchFeed(url: string): Promise<string> {
  const signal = AbortSignal.timeout(10_000)
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isAllowedFeedUrl(current)) throw new Error('адресът на календара не е разрешен')
    const res = await fetch(current, { signal, cache: 'no-store', redirect: 'manual', headers: { 'User-Agent': 'ReservAItion-Hub/1.0' } })
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location')
      await res.body?.cancel().catch(() => {})
      if (!loc) throw new Error('пренасочване без адрес')
      try { current = new URL(loc, current).toString() } catch { throw new Error('невалидно пренасочване') }
      continue
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return readCapped(res)
  }
  throw new Error('твърде много пренасочвания')
}

function depsFor(db: SupabaseClient, tenantId: string, propertyName: string): SyncDeps {
  return {
    fetchText: fetchFeed,
    async loadBlocks(link) {
      const { data, error } = await db.from('external_blocks')
        .select('uid, start_date, end_date, removed_at')
        .eq('property_id', link.property_id).eq('channel', link.channel)
      if (error) throw new Error(error.message)
      return data ?? []
    },
    async saveResult(link, r) {
      // един и същ uid два пъти в един upsert води до Postgres 21000; последният печели
      const unique = [...new Map(r.upserts.map(e => [e.uid, e])).values()]
      if (unique.length) {
        const { error } = await db.from('external_blocks').upsert(
          unique.map(e => ({
            tenant_id: tenantId, property_id: link.property_id, channel: link.channel,
            uid: e.uid, start_date: e.start, end_date: e.end, removed_at: null,
          })),
          { onConflict: 'property_id,channel,uid' },
        )
        if (error) throw new Error(error.message)
      }
      if (r.removedUids.length) {
        const { error } = await db.from('external_blocks')
          .update({ removed_at: new Date().toISOString() })
          .eq('property_id', link.property_id).eq('channel', link.channel).in('uid', r.removedUids)
        if (error) throw new Error(error.message)
      }
      const now = new Date().toISOString()
      const { error: linkErr } = await db.from('channel_links').update({ last_synced_at: now, last_ok_at: now, fail_count: 0, last_error: null }).eq('id', link.id)
      if (linkErr) throw new Error(linkErr.message)
    },
    async markFailure(link, reason) {
      const failCount = link.fail_count + 1
      const { error } = await db.from('channel_links').update({ last_synced_at: new Date().toISOString(), fail_count: failCount, last_error: reason }).eq('id', link.id)
      if (error) throw new Error(error.message)
      return failCount
    },
    async notify(message) {
      await sendTelegram(`Хъб: ${propertyName}`, { Съобщение: message })
    },
  }
}

/** PostgREST връща обект за many-to-one, но типовете/версиите може да дадат масив. */
export function propertyName(embedded: unknown): string {
  const first = Array.isArray(embedded) ? embedded[0] : embedded
  const name = (first as { name?: unknown } | null | undefined)?.name
  return typeof name === 'string' && name ? name : 'имот'
}

export async function runHubSync(db: SupabaseClient) {
  const today = todayInSofia()
  const { data: links, error } = await db.from('channel_links')
    .select('id, tenant_id, property_id, channel, url, fail_count, properties(name)')
  if (error) throw new Error(error.message)

  const touched = new Map<string, { tenantId: string; name: string }>()
  const results: unknown[] = []
  const queue = [...(links ?? [])]

  // по 5 едновременно
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let l = queue.shift(); l; l = queue.shift()) {
      const name = propertyName(l.properties)
      touched.set(l.property_id, { tenantId: l.tenant_id, name })
      try {
        const out = await syncLink(l as LinkRow, depsFor(db, l.tenant_id, name), today)
        results.push({ property: name, channel: l.channel, ...out })
      } catch (e) {
        results.push({ property: name, channel: l.channel, status: 'error', reason: e instanceof Error ? e.message : String(e) })
      }
    }
  }))

  let alerts = 0
  const errors: string[] = []
  for (const [propertyId, { tenantId, name }] of touched) {
    try {
      const items = await loadOccupancy(db, propertyId, today)
      for (const c of findConflicts(items)) {
        const { data: fresh } = await db.from('hub_alerts')
          .upsert({ tenant_id: tenantId, alert_key: `conflict:${propertyId}:${c.key}` }, { onConflict: 'tenant_id,alert_key', ignoreDuplicates: true })
          .select('id')
        if (fresh && fresh.length > 0) {
          const sent = await sendTelegram('ДВОЙНА РЕЗЕРВАЦИЯ', { Съобщение: conflictMessage(name, c) })
          if (sent) {
            alerts++
          } else {
            // не е доставено: махаме реда, за да се опита пак при следващото пускане
            const { error: delErr } = await db.from('hub_alerts').delete().eq('id', fresh[0].id)
            if (delErr) throw new Error(delErr.message)
          }
        }
      }
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return { synced: results.length, alerts, results, errors }
}
