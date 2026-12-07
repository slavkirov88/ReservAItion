import { NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/hub/cron-auth'
import { serviceDb } from '@/lib/hub/db'
import { runHubSync } from '@/lib/hub/sync-runner'

export const maxDuration = 60

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json(await runHubSync(serviceDb()))
  } catch (e) {
    console.error('[Cron] hub-sync', e)
    return NextResponse.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
