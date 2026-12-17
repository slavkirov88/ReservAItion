'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { STAGE_LABEL, type Stage } from '@/lib/crm/guest-body'
import { dmy } from '@/components/properties/setup/shared'

type Row = { id: string; name: string; phone: string; email: string; stage: Stage; stays: number; nights: number; paid: number; last: string | null; created_at?: string | null }

const SOFIA = new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const inquiredAt = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : SOFIA.format(d).replace(' г.', '').replace(',', '')
}

const newReservationHref = (g: { name: string; phone: string }) =>
  `/properties/new?name=${encodeURIComponent(g.name)}&phone=${encodeURIComponent(g.phone)}`

export default function GuestsPage() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', email: '' })

  async function create() {
    const r = await fetch('/api/hub/guests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const d = await r.json().catch(() => ({}))
    if (r.status === 409 && d.id) { toast.message('Този гост вече го има, отварям го'); router.push(`/properties/guests/${d.id}`); return }
    if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
    toast.success('Гостът е добавен')
    router.push(`/properties/guests/${d.id}`)
  }

  async function remove(g: Row) {
    const label = g.name || g.phone || g.email || 'този гост'
    const extra = g.stays > 0 ? ' Резервациите му остават, но вече няма да са свързани с него.' : ''
    if (!window.confirm(`Да изтрия ли „${label}“ завинаги?${extra}`)) return
    const r = await fetch(`/api/hub/guests/${g.id}`, { method: 'DELETE' })
    if (!r.ok) { const d = await r.json().catch(() => ({})); toast.error(d.error ?? `Грешка ${r.status}`); return }
    setRows(rs => (rs ? rs.filter(x => x.id !== g.id) : rs))
    toast.success('Гостът е изтрит')
  }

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
      <div className="flex flex-wrap gap-2">
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Търси по име, телефон или имейл" autoComplete="off" aria-label="Търсене" className="max-w-md" />
        <Button type="button" variant="outline" onClick={() => setAdding(a => !a)}>{adding ? 'Затвори' : 'Нов гост'}</Button>
      </div>
      {adding && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border p-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Име" aria-label="Име" className="w-48" />
          <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Телефон" type="tel" aria-label="Телефон" className="w-44" />
          <Input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Имейл" type="email" aria-label="Имейл" className="w-56" />
          <Button type="button" disabled={!form.name.trim() && form.phone.replace(/\D/g, '').length < 7} onClick={create}>Добави</Button>
        </div>
      )}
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
                {inquiredAt(g.created_at) && <div className="truncate text-xs text-muted-foreground">Запитване: {inquiredAt(g.created_at)}</div>}
              </Link>
              <div className="text-sm text-muted-foreground">
                {g.stays > 0 ? <>{g.stays}× · {g.nights} нощ. · <Money value={g.paid} />{g.last ? ` · ${dmy(g.last)}` : ''}</> : 'Още без престой'}
              </div>
              <Badge variant="outline">{STAGE_LABEL[g.stage]}</Badge>
              <Link href={newReservationHref(g)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>Нова резервация</Link>
              <Button type="button" variant="outline" size="sm" className="text-red-400" onClick={() => remove(g)}>Изтрий</Button>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length >= 500 && <p className="text-xs text-muted-foreground">Показани са първите 500. Търси, за да стесниш.</p>}
    </div>
  )
}
