import { generateSystemPrompt } from './prompt-generator'

test('generates Bulgarian prompt with room types', () => {
  const profile = {
    business_name: 'Дентален Център Иванов',
    address: 'ул. Витоша 15, София',
    room_types: [{ name: 'Преглед', capacity: 2, price_per_night: 80 }],
    faqs: [{ question: 'Паркинг?', answer: 'Да, пред сградата.' }],
    booking_rules: '',
    welcome_message_bg: 'Здравейте!'
  }
  const prompt = generateSystemPrompt(profile, ['bg', 'en'])
  expect(prompt).toContain('Дентален Център Иванов')
  expect(prompt).toContain('Преглед')
  expect(prompt).toContain('80 €/нощ')
  expect(prompt).toContain('Паркинг?')
})

test('Bulgarian only when en not in languages', () => {
  const profile = {
    business_name: 'Test', address: 'Sofia',
    room_types: [], faqs: [], booking_rules: '', welcome_message_bg: 'Здравейте!'
  }
  const prompt = generateSystemPrompt(profile, ['bg'])
  expect(prompt).toContain('само на български')
})

test('includes booking rules when provided', () => {
  const profile = {
    business_name: 'Test', address: 'Sofia',
    room_types: [], faqs: [], booking_rules: 'Само с предварителна заявка',
    welcome_message_bg: 'Здравейте!'
  }
  const prompt = generateSystemPrompt(profile, ['bg'])
  expect(prompt).toContain('Само с предварителна заявка')
})

test('uses hub properties instead of room types and adds the sales rules', () => {
  const prompt = generateSystemPrompt({
    business_name: 'Студиото До Морето', address: '',
    room_types: [{ name: 'Стара стая', capacity: 2, price_per_night: 50 }],
    faqs: [], booking_rules: '', welcome_message_bg: 'Здравейте!',
    properties_text: '- Апартамент 5: Приморско; до 4 гости',
  }, ['bg'])
  expect(prompt).toContain('ИМОТИ')
  expect(prompt).toContain('Апартамент 5: Приморско')
  expect(prompt).not.toContain('Стара стая')
  expect(prompt).toContain('предложи другите свободни дати')
})
