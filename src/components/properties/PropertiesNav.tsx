import Link from 'next/link'

const tabs = [
  { href: '/properties/search', label: 'Свободни' },
  { href: '/properties', label: 'Календар' },
  { href: '/properties/new', label: 'Нова резервация' },
  { href: '/properties/holds', label: 'Задържани' },
  { href: '/properties/expenses', label: 'Разходи' },
  { href: '/properties/report', label: 'Отчет' },
  { href: '/properties/setup', label: 'Имоти и линкове' },
]

export function PropertiesNav() {
  return (
    <nav className="mb-4 flex flex-wrap gap-2 border-b pb-2 text-sm">
      {tabs.map(t => <Link key={t.href} href={t.href} className="rounded px-3 py-1 hover:bg-muted">{t.label}</Link>)}
    </nav>
  )
}
