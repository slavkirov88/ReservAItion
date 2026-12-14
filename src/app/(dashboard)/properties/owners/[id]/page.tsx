'use client'
import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { dmy } from '@/components/properties/setup/shared'
import { OWNER_STAGES, OWNER_STAGE_CLASS, OWNER_STAGE_LABEL, type OwnerStage } from '@/lib/crm/owner-body'

type Owner = { id: string; name: string; phone: string; email: string; company: string; eik: string; stage: OwnerStage; source: string; property_type: string; location: string; properties_count: number | null; notes: { at: string; text: string }[] }
type Data = { owner: Owner; properties: { id: string; name: string }[]; contracts: { id: string; kind: string; date_from: string | null; date_to: string | null; note: string }[] }

const SOURCE: Record<string, string> = { manual: 'На ръка', site: 'Сайт', meta: 'Реклама', excel: 'Стара таблица', other: 'Друго' }

export default function OwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', email: '', company: '', location: '' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  const load = useCallback(async () => {
    const r = await fetch(`/api/hub/owners/${id}`)
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? `Грешка ${r.status}`); return }
    setError(''); setData(d as Data)
    const o = d.owner as Owner
    setForm({ name: o.name ?? '', phone: o.phone ?? '', email: o.email ?? '', company: o.company ?? '', location: o.location ?? '' })
  }, [id])
  useEffect(() => { load().catch(() => setError('Неуспешно зареждане')) }, [load])

  async function patch(body: Record<string, unknown>, ok: string) {
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/owners/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
      toast.success(ok); await load()
    } finally { setBusy(false) }
  }

  async function remove() {
    if (!window.confirm('Да изтрия ли този собственик с бележките му? Имотите остават.')) return
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/owners/${id}`, { method: 'DELETE' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
      toast.success('Изтрито')
      router.push('/properties/owners')
    } finally { setBusy(false) }
  }

  const o = data?.owner
  const dirty = !!o && (form.name !== (o.name ?? '') || form.phone !== (o.phone ?? '') || form.email !== (o.email ?? '') || form.company !== (o.company ?? '') || form.location !== (o.location ?? ''))

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PropertiesNav />
      <Link href="/properties/owners" className="text-sm text-muted-foreground hover:text-foreground">← Всички собственици</Link>
      {error && <p role="alert" className="rounded-xl border p-4 text-sm text-red-400">{error}</p>}
      {!data && !error && <Skeleton className="h-64 w-full" />}
      {data && o && (
        <>
          <section className="space-y-3 rounded-xl border p-4">
            <h1 className="text-xl font-semibold">{o.name || 'Собственик'}</h1>
            <p className="text-xs text-muted-foreground">
              Откъде е дошъл: {SOURCE[o.source] ?? o.source}
              {[o.property_type, o.properties_count ? `${o.properties_count} имота` : ''].filter(Boolean).length > 0 && ` · ${[o.property_type, o.properties_count ? `${o.properties_count} имота` : ''].filter(Boolean).join(', ')}`}
            </p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Етап">
              {OWNER_STAGES.map(s => (
                <Button key={s} type="button" size="sm" variant="outline" disabled={busy}
                  className={o.stage === s ? OWNER_STAGE_CLASS[s] : ''}
                  onClick={() => o.stage !== s && patch({ stage: s }, 'Етапът е променен')}>
                  {OWNER_STAGE_LABEL[s]}
                </Button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label htmlFor="oname">Име</Label><Input id="oname" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="ophone">Телефон</Label><Input id="ophone" type="tel" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="oemail">Имейл</Label><Input id="oemail" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="oloc">Град или локация</Label><Input id="oloc" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} /></div>
              <div className="space-y-1 sm:col-span-2"><Label htmlFor="ocomp">Фирма</Label><Input id="ocomp" value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} /></div>
            </div>
            {dirty && <Button type="button" disabled={busy} onClick={() => patch(form, 'Запазено')}>Запази</Button>}
          </section>

          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="font-medium">Имоти при нас</h2>
            {data.properties.length === 0 && <p className="text-sm text-muted-foreground">Още няма свързани имоти.</p>}
            <ul className="divide-y text-sm">
              {data.properties.map(p => <li key={p.id} className="py-2"><Link href={`/properties/setup/${p.id}`} className="hover:underline">{p.name}</Link></li>)}
            </ul>
          </section>

          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="font-medium">Бележки</h2>
            <div className="flex gap-2">
              <Input value={note} onChange={e => setNote(e.target.value)} placeholder="Например: обадих се, иска да мисли до петък" aria-label="Нова бележка" />
              <Button type="button" disabled={busy || !note.trim()} onClick={async () => { await patch({ addNote: note }, 'Бележката е добавена'); setNote('') }}>Добави</Button>
            </div>
            <ul className="space-y-1 text-sm">
              {o.notes.map((n, i) => <li key={i}><span className="text-muted-foreground">{dmy(n.at)}</span> {n.text}</li>)}
              {o.notes.length === 0 && <li className="text-muted-foreground">Още няма бележки.</li>}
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
