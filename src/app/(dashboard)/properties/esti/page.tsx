'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { ConfirmDialog } from '@/components/properties/setup/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBg } from '@/lib/hub/date-range'
import { todayInSofia } from '@/lib/hub/dates'

type Item = { id: string; propertyName: string; source: 'direct' | 'booking' | 'airbnb'; checkIn: string; checkOut: string; name: string; citizenship: string }

const SOURCE: Record<Item['source'], string> = { direct: 'Директна', booking: 'Booking', airbnb: 'Airbnb' }

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

export default function EstiPage() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const today = todayInSofia()

  const load = useCallback(() => {
    fetch('/api/hub/esti/pending')
      .then(async r => {
        if (!r.ok) throw new Error(await errorOf(r))
        return r.json() as Promise<{ items: Item[] }>
      })
      .then(d => {
        setItems(d.items)
        // По подразбиране: всички, които вече са пристигнали.
        setPicked(new Set(d.items.filter(i => i.checkIn <= today).map(i => i.id)))
        setError(null)
      })
      .catch(e => setError(e instanceof Error ? e.message : 'Грешка'))
  }, [today])
  useEffect(() => { load() }, [load])

  const ids = useMemo(() => [...picked], [picked])
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function download() {
    setBusy(true)
    try {
      const r = await fetch('/api/hub/esti/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const blob = await r.blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `esti-${today}.xlsx`
      a.click()
      URL.revokeObjectURL(a.href)
      toast.success('Файлът е свален. Качи го в ЕСТИ с „Прикачи ексел файл“.')
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  async function mark() {
    setBusy(true)
    try {
      const r = await fetch('/api/hub/esti/mark', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const d = await r.json() as { marked: number }
      toast.success(`Отбелязани като подадени: ${d.marked}`)
      load()
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader
        title="ЕСТИ"
        description="Гостите, които са се регистрирали, но още не са подадени в ЕСТИ. В деня на пристигане свали файла, качи го в ЕСТИ и после ги отбележи като подадени. Бъдещите гости се подават чак след пристигането."
        actions={items && items.length > 0 ? (
          <>
            <Button type="button" disabled={busy || ids.length === 0} onClick={download}>Свали файл ({ids.length})</Button>
            <Button type="button" variant="outline" disabled={busy || ids.length === 0} onClick={() => setConfirm(true)}>Маркирай като подадени</Button>
          </>
        ) : undefined}
      />
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {items === null && !error && (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map(i => <Skeleton key={i} className="h-12 w-full" />)}</div>
      )}
      {items !== null && items.length === 0 && (
        <EmptyState title="Всички гости са подадени" hint="Новите регистрации от страницата за госта ще се появят тук." />
      )}
      {items && items.length > 0 && (
        <div className="divide-y rounded-xl border">
          {items.map(i => (
            <label key={i.id} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/40">
              <input type="checkbox" className="size-4 accent-primary" checked={picked.has(i.id)} disabled={i.checkIn > today} onChange={() => toggle(i.id)} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{i.name} {i.citizenship !== 'BG' && <span className="text-muted-foreground">· {i.citizenship}</span>}</p>
                <p className="text-muted-foreground">{i.propertyName} · {SOURCE[i.source]} · {formatBg(i.checkIn)} – {formatBg(i.checkOut)}</p>
              </div>
              {i.checkIn > today && <span className="text-xs text-muted-foreground">след пристигане</span>}
            </label>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Подадени ли са в ЕСТИ?"
        description={`Отбележи ${ids.length} ${ids.length === 1 ? 'гост' : 'гости'} като подадени само след като ЕСТИ е приела файла. След това гостите не могат да променят данните си.`}
        confirmLabel="Да, подадени са"
        onConfirm={mark}
      />
    </div>
  )
}
