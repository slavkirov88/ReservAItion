import { isAllowedFeedUrl, MAX_FEED_BYTES } from './feed-url'

describe('isAllowedFeedUrl', () => {
  it.each([
    'https://ical.booking.com/v1/export?t=abc',
    'https://www.airbnb.com/calendar/ical/123.ics?s=x',
    'https://www.airbnb.bg/calendar/ical/1.ics',
    'https://www.airbnb.co.uk/calendar/ical/1.ics',
  ])('accepts %s', url => expect(isAllowedFeedUrl(url)).toBe(true))

  it.each([
    'http://ical.booking.com/v1/export?t=abc',
    'https://169.254.169.254/',
    'https://[::1]/',
    'https://localhost/',
    'https://evil.com/booking.com',
    'https://booking.com.evil.com/',
    'https://user:pw@ical.booking.com/x',
    'not a url',
    '',
  ])('rejects %s', url => expect(isAllowedFeedUrl(url)).toBe(false))

  it('caps feed size', () => expect(MAX_FEED_BYTES).toBe(2_000_000))
})
