import { NextResponse } from 'next/server'
import { serviceDb } from '@/lib/hub/db'
import { isGuestToken } from '@/lib/hub/guest-token'
import { isValidToken } from '@/lib/hub/cleaner-view'

// Публично: манифест за линк на чистачка, собственик или гост, така че иконата на началния екран
// да отваря точно техния линк (не панела). Токенът в адреса е единственото удостоверяване.
// Връща само името на вида линк; без данни за имоти или хора.
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams
  const kind = sp.get('k')
  const token = sp.get('t') ?? ''
  let name = ''
  let start = ''
  let scope = ''
  if (kind === 'g' && isGuestToken(token)) {
    name = 'Моят престой'; start = `/g/${token}`; scope = '/g/'
  } else if (kind === 'v' && isValidToken(token)) {
    const { data: link } = await serviceDb().from('hub_links').select('kind').eq('token', token).maybeSingle()
    if (!link) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    name = link.kind === 'cleaner' ? 'График за почистване' : 'Отчет за собственика'
    start = `/v/${token}`; scope = '/v/'
  } else {
    return NextResponse.json({ error: 'invalid' }, { status: 400 })
  }
  return NextResponse.json({
    name, short_name: name.length > 12 ? name.split(' ')[0] : name, start_url: start, scope, display: 'standalone', orientation: 'portrait',
    background_color: '#000000', theme_color: '#000000', lang: 'bg',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' } })
}
