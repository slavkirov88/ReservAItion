import { cronAuthorized } from './cron-auth'

const req = (auth?: string) => new Request('http://x/api/cron/hub-sync', { headers: auth ? { authorization: auth } : {} })

describe('cronAuthorized', () => {
  const OLD = process.env.CRON_SECRET
  afterEach(() => { process.env.CRON_SECRET = OLD })
  it('accepts the right bearer', () => { process.env.CRON_SECRET = 's3'; expect(cronAuthorized(req('Bearer s3'))).toBe(true) })
  it('rejects a wrong or missing bearer', () => {
    process.env.CRON_SECRET = 's3'
    expect(cronAuthorized(req('Bearer nope'))).toBe(false)
    expect(cronAuthorized(req())).toBe(false)
  })
  it('rejects everything when no secret is configured', () => {
    delete process.env.CRON_SECRET
    expect(cronAuthorized(req('Bearer undefined'))).toBe(false)
  })
})
