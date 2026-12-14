'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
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
  { title: 'Контакти', items: [{ href: '/properties/guests', label: 'Гости' }, { href: '/properties/owners', label: 'Собственици' }] },
  { title: 'Финанси', items: [{ href: '/properties/report', label: 'Отчет' }, { href: '/properties/expenses', label: 'Разходи' }] },
  { title: 'Настройки', items: [{ href: '/properties/setup', label: 'Имоти и линкове' }, { href: '/properties/nearby', label: 'Наоколо' }] },
]

/** Петте най-нужни неща на телефон; всичко останало е под "Още". */
const bottom: Item[] = [
  { href: '/properties', label: 'Днес' },
  { href: '/properties/calendar', label: 'Календар' },
  { href: '/properties/new', label: 'Нова' },
  { href: '/properties/guests', label: 'Гости' },
]
const isActive = (pathname: string, href: string) =>
  pathname === href || (href === '/properties/guests' && pathname.startsWith('/properties/guests/')) || (href === '/properties/setup' && pathname.startsWith('/properties/setup/')) || (href === '/properties/owners' && pathname.startsWith('/properties/owners/'))

export function PropertiesNav() {
  const pathname = usePathname()
  // Листът "Още" се затваря сам при смяна на страницата: помним на коя страница е отворен.
  const [moreFor, setMoreFor] = useState<string | null>(null)
  const moreOpen = moreFor === pathname
  const moreActive = !bottom.some(b => isActive(pathname, b.href))
  return (
    <>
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

    {/* Телефон: долна лента с най-нужните и лист "Още" със всичко останало. */}
    <nav aria-label="Основно меню" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {moreOpen && (
        <div className="max-h-[70dvh] space-y-3 overflow-y-auto border-b p-4">
          {groups.filter(g => g.title !== 'Днес').map(g => (
            <div key={g.title}>
              <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">{g.title}</p>
              <div className="grid grid-cols-2 gap-2">
                {g.items.filter(t => !bottom.some(b => b.href === t.href)).map(t => (
                  <Link key={t.href} href={t.href} className={cn('rounded-lg border px-3 py-3 text-center text-sm', isActive(pathname, t.href) ? 'bg-primary text-primary-foreground' : '')}>{t.label}</Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-5">
        {bottom.map(t => (
          <li key={t.href}>
            <Link href={t.href} aria-current={isActive(pathname, t.href) ? 'page' : undefined}
              className={cn('flex h-14 items-center justify-center text-xs font-medium', isActive(pathname, t.href) ? 'text-primary' : 'text-muted-foreground')}>
              {t.label}
            </Link>
          </li>
        ))}
        <li>
          <button type="button" aria-expanded={moreOpen} onClick={() => setMoreFor(moreOpen ? null : pathname)}
            className={cn('flex h-14 w-full items-center justify-center text-xs font-medium', moreOpen || moreActive ? 'text-primary' : 'text-muted-foreground')}>
            Още
          </button>
        </li>
      </ul>
    </nav>
    </>
  )
}
