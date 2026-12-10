import type { GuestLang } from './guest-page-view'

const T = {
  bg: {
    hello: 'Здравейте', stay: 'Вашият престой', checkIn: 'Настаняване', checkOut: 'Напускане',
    nights1: '1 нощувка', nightsN: (n: number) => `${n} нощувки`,
    payment: 'Плащане', total: 'Обща сума', paid: 'Платено', left: 'Остава за плащане', paidAll: 'Сумата е платена изцяло.',
    holdTitle: 'Датите са задържани за вас', holdUntil: 'Задържането е до', holdHint: 'Платете капаро, за да потвърдим резервацията.',
    arrival: 'Пристигане', checkInTime: 'Час за настаняване', checkOutTime: 'Час за напускане', address: 'Адрес', openMap: 'Отвори в картата',
    access: 'Вход и Wi-Fi', entrance: 'Как се влиза', wifi: 'Wi-Fi', wifiName: 'Мрежа', wifiPassword: 'Парола', parking: 'Паркинг',
    later: 'Инструкциите за вход, Wi-Fi и паркинг ще се покажат 1 ден преди пристигане.',
    rules: 'Правила', leaving: 'При напускане', questions: 'Въпроси и отговори', contact: 'Връзка с нас', call: 'Обади се', viber: 'Пиши във Viber',
    inactiveTitle: 'Резервацията не е активна', inactiveText: 'Този линк вече не е валиден. Ако имате въпроси, свържете се с нас.',
    language: 'English',
  },
  en: {
    hello: 'Hello', stay: 'Your stay', checkIn: 'Check-in', checkOut: 'Check-out',
    nights1: '1 night', nightsN: (n: number) => `${n} nights`,
    payment: 'Payment', total: 'Total', paid: 'Paid', left: 'Balance due', paidAll: 'Fully paid.',
    holdTitle: 'The dates are held for you', holdUntil: 'Held until', holdHint: 'Please pay the deposit so we can confirm your booking.',
    arrival: 'Arrival', checkInTime: 'Check-in time', checkOutTime: 'Check-out time', address: 'Address', openMap: 'Open in Maps',
    access: 'Entry and Wi-Fi', entrance: 'How to get in', wifi: 'Wi-Fi', wifiName: 'Network', wifiPassword: 'Password', parking: 'Parking',
    later: 'Entry, Wi-Fi and parking instructions will appear 1 day before your arrival.',
    rules: 'House rules', leaving: 'When leaving', questions: 'Questions and answers', contact: 'Contact us', call: 'Call', viber: 'Message on Viber',
    inactiveTitle: 'This booking is not active', inactiveText: 'This link is no longer valid. If you have questions, please contact us.',
    language: 'Български',
  },
} as const

export const guestText = (lang: GuestLang) => T[lang]
