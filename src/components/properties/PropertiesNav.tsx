'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

type Item = { href: string; label: string }
const groups: { title: string; items: Item[] }[] = [
  { title: 'Днес', items: [{ href: '/properties', label: 'Днес' }] },
  {
    title: 'Резервации',
    items: [
      { href: '/properties/reservations', label: 'Списък' },
      { href: '/properties/calendar', label: 'Календар' },
      { href: '/properties/new', label: 'Нова резервация' },
      { href: '/properties/holds', label: 'Задържани' },
      { href: '/properties/search', label: 'Свободни' },
      { href: '/properties/esti', label: 'ЕСТИ' },
    ],
  },
  { title: 'Финанси', items: [{ href: '/properties/report', label: 'Отчет' }, { href: '/properties/expenses', label: 'Разходи' }] },
  { title: 'Настройки', items: [{ href: '/properties/setup', label: 'Имоти и линкове' }, { href: '/properties/nearby', label: 'Наоколо' }] },
]

export function PropertiesNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Имоти" className="mb-4 overflow-x-auto border-b pb-2 [scrollbar-width:thin] md:overflow-visible">
      <ul className="flex w-max items-center gap-1 text-sm md:w-auto md:flex-wrap md:gap-y-2">
        {groups.map((g, gi) => (
          <li key={g.title} className={cn('flex items-center gap-1', gi > 0 && 'ml-2 border-l pl-3')}>
            {g.items.length > 1 && <span className="hidden text-xs uppercase tracking-wide text-muted-foreground sm:inline">{g.title}</span>}
            {g.items.map(t => {
              const active = pathname === t.href || (t.href === '/properties/setup' && pathname.startsWith('/properties/setup/'))
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'whitespace-nowrap rounded-md px-3 py-1.5 transition-colors',
                    active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {t.label}
                </Link>
              )
            })}
          </li>
        ))}
      </ul>
    </nav>
  )
}
