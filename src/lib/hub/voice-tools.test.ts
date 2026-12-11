import { voiceGuests, voiceInquiryInput, voiceStayInput } from './voice-tools'
import { parseInquiry, parseStayQuery } from './widget-chat'

describe('voiceGuests', () => {
  it('adds adults and children, strings included', () => {
    expect(voiceGuests({ adults: '2', children: '1' })).toBe(3)
    expect(voiceGuests({ adults: 2 })).toBe(2)
    expect(voiceGuests({})).toBeUndefined()
    expect(voiceGuests({ adults: '', children: '' })).toBeUndefined()
  })
})

describe('voiceStayInput', () => {
  it('maps Vapi params to the hub stay query', () => {
    const input = voiceStayInput({ check_in_date: '2027-07-01', check_out_date: '2027-07-04', adults: '2', children: '1', pets: 'true', room_type: 'Апартамент 5' })
    expect(input).toEqual({ check_in: '2027-07-01', check_out: '2027-07-04', guests: 3, property: 'Апартамент 5', pets: true })
    expect(parseStayQuery(input, '2026-12-11')).toEqual({ ok: true, value: { checkIn: '2027-07-01', checkOut: '2027-07-04', guests: 3, property: 'Апартамент 5', pets: true } })
  })
  it('leaves out what the guest did not say', () => {
    expect(voiceStayInput({ check_in_date: '2027-07-01', check_out_date: '2027-07-04', pets: false })).toEqual({ check_in: '2027-07-01', check_out: '2027-07-04' })
  })
})

describe('voiceInquiryInput', () => {
  it('uses the caller number and keeps children and pets in the note', () => {
    const input = voiceInquiryInput({
      guest_name: 'Мария Иванова', check_in_date: '2027-07-01', check_out_date: '2027-07-04',
      adults: '2', children: '2', children_ages: '5 и 8', pets: true, room_type: 'Студио 222',
    }, '+359888123456')
    expect(input).toEqual({
      name: 'Мария Иванова', phone: '+359888123456', property: 'Студио 222',
      check_in: '2027-07-01', check_out: '2027-07-04', guests: 4,
      note: 'възрастни: 2; деца: 2 (5 и 8); с домашен любимец',
    })
    expect(parseInquiry(input).ok).toBe(true)
  })
  it('prefers the phone the guest said; fails without any phone', () => {
    expect(voiceInquiryInput({ guest_name: 'Иван', guest_phone: '0888111222' }, '+359999').phone).toBe('0888111222')
    expect(parseInquiry(voiceInquiryInput({ guest_name: 'Иван' }, null)).ok).toBe(false)
  })
})
