'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { STAGE_LABEL, type Stage } from '@/lib/crm/guest-body'
import { dmy } from '@/components/properties/setup/shared'

type Row = { id: string; name: string; phone: string; email: string; stage: Stage; stays: number; nights: number; paid: number; last: string | null }

const newReservationHref = (g: { name: string; phone: string }) =>
  `/properties/new?name=${encodeURIComponent(g.name)}&phone=${encodeURIComponent(g.phone)}`

export default function GuestsPage() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stale = false
    const t = setTimeout(() => {
      fetch(`/api/hub/guests?q=${encodeURIComponent(q)}`)
        .then(async r => {
          const d = await r.json().catch(() => ({}))
          if (stale) return
          if (!r.ok) { setError(d.error ?? `Грешка ${r.status}`); return }
          setError(''); setRows(d.guests as Row[])
        })
        .catch(() => { if (!stale) setError('Неуспешно зареждане') })
    }, 250)
    return () => { stale = true; clearTimeout(t) }
  }, [q])

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader title="Гости" description="Всеки, който е резервирал при теб, и всеки, който е питал. Търси по име или телефон." />
      <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Търси по име, телефон или имейл" autoComplete="off" aria-label="Търсене" className="max-w-md" />
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {!rows && !error && <Skeleton className="h-40 w-full" />}
      {rows && rows.length === 0 && <EmptyState title="Няма гости" hint={q ? 'Опитай с друго име или телефон.' : 'Гостите се създават сами при нова резервация с телефон.'} />}
      {rows && rows.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {rows.map(g => (
            <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
              <Link href={`/properties/guests/${g.id}`} className="min-w-0 flex-1 basis-48">
                <div className="truncate font-medium">{g.name || 'Без име'}</div>
                <div className="truncate text-sm text-muted-foreground">{g.phone || g.email || 'Без телефон'}</div>
              </Link>
              <div className="text-sm text-muted-foreground">
                {g.stays > 0 ? <>{g.stays}× · {g.nights} нощ. · <Money value={g.paid} />{g.last ? ` · ${dmy(g.last)}` : ''}</> : 'Още без престой'}
              </div>
              <Badge variant="outline">{STAGE_LABEL[g.stage]}</Badge>
              <Link href={newReservationHref(g)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>Нова резервация</Link>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length >= 500 && <p className="text-xs text-muted-foreground">Показани са първите 500. Търси, за да стесниш.</p>}
    </div>
  )
}
