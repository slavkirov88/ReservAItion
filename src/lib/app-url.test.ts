import { appBase, appUrl, safeNext } from './app-url'

describe('appBase', () => {
  it('falls back to production', () => { expect(appBase({})).toBe('https://reservaition.io') })
  it('uses HUB_APP_URL when https', () => {
    expect(appBase({ HUB_APP_URL: 'https://hub.example.com/' })).toBe('https://hub.example.com')
    expect(appBase({ HUB_APP_URL: 'http://localhost:3000' })).toBe('https://reservaition.io')
  })
  it('uses the Vercel production host', () => {
    expect(appBase({ VERCEL_PROJECT_PRODUCTION_URL: 'reservaition.io' })).toBe('https://reservaition.io')
    expect(appBase({ VERCEL_PROJECT_PRODUCTION_URL: 'my-app.vercel.app' })).toBe('https://my-app.vercel.app')
  })
  it('joins paths', () => { expect(appUrl('properties/r/1', {})).toBe('https://reservaition.io/properties/r/1') })
})

describe('safeNext', () => {
  it('accepts internal paths', () => { expect(safeNext('/properties/r/abc')).toBe('/properties/r/abc') })
  it('rejects external and odd values', () => {
    for (const v of ['//evil.com', '/\\evil.com', 'https://evil.com', '', 'x', '/a\nb', 5, null]) expect(safeNext(v)).toBeNull()
  })
})
