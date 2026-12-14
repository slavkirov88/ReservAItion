'use client'
import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { Money } from '@/components/properties/ui/Money'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { dmy } from '@/components/properties/setup/shared'
import { STAGES, STAGE_LABEL, type Stage } from '@/lib/crm/guest-body'

type Guest = { id: string; name: string; phone: string; email: string; stage: Stage; source: string; notes: { at: string; text: string }[] }
type Stay = { id: string; status: string; checkIn: string; checkOut: string; total: number | null; paid: number; channel: string; property: string }
type Inquiry = { id: string; receivedAt: string; place: string; checkIn: string | null; checkOut: string | null; guests: number | null; message: string }
type Data = { guest: Guest; stays: Stay[]; inquiries: Inquiry[]; today: string; stats: { stays: number; nights: number; paid: number; last: string | null } }

const SOURCE: Record<string, string> = { reservation: 'Резервация', manual: 'На ръка', site: 'Сайт', sheet: 'Таблица', meta: 'Реклама', other: 'Друго' }

export default function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', email: '' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  const load = useCallback(async () => {
    const r = await fetch(`/api/hub/guests/${id}`)
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? `Грешка ${r.status}`); return }
    setError(''); setData(d as Data)
    setForm({ name: d.guest.name, phone: d.guest.phone, email: d.guest.email })
  }, [id])
  useEffect(() => { load().catch(() => setError('Неуспешно зареждане')) }, [load])

  async function patch(body: Record<string, unknown>, ok: string) {
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/guests/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
      toast.success(ok); await load()
    } finally { setBusy(false) }
  }

  async function remove() {
    if (!window.confirm('Да изтрия ли този гост? Запитванията му се трият, резервациите остават.')) return
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/guests/${id}`, { method: 'DELETE' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
      toast.success('Изтрито')
      router.push('/properties/guests')
    } finally { setBusy(false) }
  }

  const g = data?.guest
  const dirty = !!g && (form.name !== g.name || form.phone !== g.phone || form.email !== g.email)

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PropertiesNav />
      <Link href="/properties/guests" className="text-sm text-muted-foreground hover:text-foreground">← Всички гости</Link>
      {error && <p role="alert" className="rounded-xl border p-4 text-sm text-red-400">{error}</p>}
      {!data && !error && <Skeleton className="h-64 w-full" />}
      {data && g && (
        <>
          <section className="space-y-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-semibold">{g.name || 'Гост'}</h1>
              <Link href={`/properties/new?name=${encodeURIComponent(g.name)}&phone=${encodeURIComponent(g.phone)}`} className={buttonVariants({ size: 'sm' })}>Нова резервация</Link>
            </div>
            <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3 text-center text-sm">
              <div><dt className="text-xs text-muted-foreground">Пъти</dt><dd>{data.stats.stays}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Нощувки</dt><dd>{data.stats.nights}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Платено</dt><dd><Money value={data.stats.paid} /></dd></div>
            </dl>
            <p className="text-xs text-muted-foreground">Откъде е дошъл: {SOURCE[g.source] ?? g.source}</p>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Етап">
              {STAGES.map(s => (
                <Button key={s} type="button" size="sm" variant={g.stage === s ? 'default' : 'outline'} disabled={busy} onClick={() => g.stage !== s && patch({ stage: s }, 'Етапът е променен')}>
                  {STAGE_LABEL[s]}
                </Button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1"><Label htmlFor="gname">Име</Label><Input id="gname" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="gphone">Телефон</Label><Input id="gphone" type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="gemail">Имейл</Label><Input id="gemail" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
            </div>
            {dirty && <Button type="button" disabled={busy} onClick={() => patch(form, 'Запазено')}>Запази</Button>}
          </section>

          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="font-medium">Нощувки</h2>
            {data.stays.length === 0 && <p className="text-sm text-muted-foreground">Още няма резервации.</p>}
            <ul className="divide-y">
              {data.stays.map(s => (
                <li key={s.id}>
                  <Link href={`/properties/r/${s.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm hover:bg-muted/40">
                    <span className="font-medium">{s.property}</span>
                    <span>{dmy(s.checkIn)} до {dmy(s.checkOut)}</span>
                    <StatusBadge status={s.status} />
                    <span className="ml-auto text-muted-foreground"><Money value={s.paid} /> / <Money value={s.total} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="font-medium">Запитвания</h2>
            {data.inquiries.length === 0 && <p className="text-sm text-muted-foreground">Няма запитвания.</p>}
            <ul className="divide-y">
              {data.inquiries.map(q => {
                const future = !!q.checkIn && !!q.checkOut && q.checkIn >= data.today
                const href = `/properties/new?name=${encodeURIComponent(g.name)}&phone=${encodeURIComponent(g.phone)}` + (future ? `&date=${q.checkIn}&out=${q.checkOut}${q.guests ? `&adults=${q.guests}` : ''}` : '')
                return (
                  <li key={q.id} className="space-y-1 py-2 text-sm">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-muted-foreground">{dmy(q.receivedAt.slice(0, 10))}</span>
                      {q.place && <span className="font-medium">{q.place}</span>}
                      {q.checkIn && q.checkOut && <span>{dmy(q.checkIn)} до {dmy(q.checkOut)}{q.guests ? ` · ${q.guests} гости` : ''}</span>}
                      <Link href={href} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'ml-auto' })}>Нова резервация</Link>
                    </div>
                    {q.message && <p className="text-muted-foreground">{q.message}</p>}
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="font-medium">Бележки</h2>
            <div className="flex gap-2">
              <Input value={note} onChange={e => setNote(e.target.value)} placeholder="Например: не вдига, оферта 940 €" aria-label="Нова бележка" />
              <Button type="button" disabled={busy || !note.trim()} onClick={async () => { await patch({ addNote: note }, 'Бележката е добавена'); setNote('') }}>Добави</Button>
            </div>
            <ul className="space-y-1 text-sm">
              {g.notes.map((n, i) => <li key={i}><span className="text-muted-foreground">{dmy(n.at)}</span> {n.text}</li>)}
              {g.notes.length === 0 && <li className="text-muted-foreground">Още няма бележки.</li>}
            </ul>
          </section>
          <div className="pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={remove} className="text-red-400">Изтрий завинаги</Button>
          </div>
        </>
      )}
    </div>
  )
}
