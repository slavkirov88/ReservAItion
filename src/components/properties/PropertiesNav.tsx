'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export type Item = { href: string; label: string }
export const groups: { title: string; items: Item[] }[] = [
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
  { title: 'Контакти', items: [{ href: '/properties/guests', label: 'Гости' }, { href: '/properties/owners', label: 'Собственици' }] },
  { title: 'Финанси', items: [{ href: '/properties/report', label: 'Отчет' }, { href: '/properties/expenses', label: 'Разходи' }] },
  { title: 'Настройки', items: [{ href: '/properties/setup', label: 'Имоти и линкове' }, { href: '/properties/nearby', label: 'Наоколо' }] },
]

/** Петте най-нужни неща на телефон; всичко останало е под "Още". */
export const bottom: Item[] = [
  { href: '/properties', label: 'Днес' },
  { href: '/properties/calendar', label: 'Календар' },
  { href: '/properties/new', label: 'Нова' },
  { href: '/properties/guests', label: 'Гости' },
]
export const isActive = (pathname: string, href: string) =>
  pathname === href || (href === '/properties/guests' && pathname.startsWith('/properties/guests/')) || (href === '/properties/setup' && pathname.startsWith('/properties/setup/')) || (href === '/properties/owners' && pathname.startsWith('/properties/owners/'))

export function PropertiesNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Имоти" className="mb-4 hidden border-b pb-2 md:block">
      {/* На телефон всички бутони се пренасят на редове, без плъзгане настрани. */}
      <ul className="flex flex-wrap items-center gap-x-1 gap-y-1.5 text-sm md:gap-y-2">
        {groups.map((g, gi) => (
          <li key={g.title} className={cn('contents md:flex md:items-center md:gap-1', gi > 0 && 'md:ml-2 md:border-l md:pl-3')}>
            {g.items.length > 1 && <span className="hidden text-xs uppercase tracking-wide text-muted-foreground md:inline">{g.title}</span>}
            {g.items.map(t => {
              const active = isActive(pathname, t.href)
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'whitespace-nowrap rounded-md px-2.5 py-1.5 transition-colors md:px-3',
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
