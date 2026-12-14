'use client'
import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { bottom, groups, isActive } from './PropertiesNav'

/**
 * Долна лента за телефон на страниците за имоти: Днес, Календар, Нова, Гости и "Още" със всичко останало.
 * Част е от подредбата на панела (не е закрепена върху съдържанието), затова нищо не остава под нея.
 */
export function MobileTabs() {
  const pathname = usePathname()
  // Листът "Още" се затваря сам при смяна на страницата: помним на коя страница е отворен.
  const [moreFor, setMoreFor] = useState<string | null>(null)
  if (!pathname.startsWith('/properties')) return null
  const moreOpen = moreFor === pathname
  const moreActive = !bottom.some(b => isActive(pathname, b.href))
  return (
    <nav aria-label="Основно меню" className="relative shrink-0 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {moreOpen && (
        <div className="absolute inset-x-0 bottom-full max-h-[70dvh] space-y-3 overflow-y-auto border-t bg-card p-4 shadow-lg">
          {groups.filter(g => g.title !== 'Днес').map(g => (
            <div key={g.title}>
              <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">{g.title}</p>
              <div className="grid grid-cols-2 gap-2">
                {g.items.filter(t => !bottom.some(b => b.href === t.href)).map(t => (
                  <Link key={t.href} href={t.href} className={cn('rounded-lg border px-3 py-3 text-center text-sm', isActive(pathname, t.href) && 'bg-primary text-primary-foreground')}>{t.label}</Link>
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
  )
}
