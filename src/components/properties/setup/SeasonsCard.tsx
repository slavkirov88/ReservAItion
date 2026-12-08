'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { ConfirmDialog } from './ConfirmDialog'
import { dmy, errorOf, type Season } from './shared'

export function SeasonsCard({ seasons, onChanged }: { seasons: Season[]; onChanged: () => void }) {
  const [toDelete, setToDelete] = useState<Season | null>(null)

  async function addSeason(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    try {
      const r = await fetch('/api/hub/seasons', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: String(f.get('name') ?? ''), startDate: String(f.get('startDate') ?? ''), endDate: String(f.get('endDate') ?? '') }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      form.reset()
      toast.success('Сезонът е добавен')
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  async function removeSeason(s: Season) {
    try {
      const r = await fetch(`/api/hub/seasons/${encodeURIComponent(s.id)}`, { method: 'DELETE' })
      if (r.ok) toast.success('Сезонът е изтрит'); else toast.error(await errorOf(r))
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Сезони</CardTitle>
        <CardDescription>Едни дати за всички имоти; цената по сезон се задава във всеки имот. Сезоните не могат да се застъпват.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {seasons.length === 0 ? (
          <EmptyState title="Още няма сезони" hint="Добави сезон отдолу, после му задай цена във всеки имот." />
        ) : (
          <ul className="divide-y rounded-lg border">
            {seasons.map(s => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span><span className="font-medium">{s.name}</span> <span className="text-muted-foreground">{dmy(s.startDate)} - {dmy(s.endDate)}</span></span>
                <Button variant="destructive" size="sm" onClick={() => setToDelete(s)}>Изтрий</Button>
              </li>
            ))}
          </ul>
        )}
        <form className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end" onSubmit={addSeason}>
          <div className="space-y-1.5"><Label htmlFor="season-name">Име</Label><Input id="season-name" name="name" required maxLength={60} /></div>
          <div className="space-y-1.5"><Label htmlFor="season-from">От</Label><Input id="season-from" name="startDate" type="date" required /></div>
          <div className="space-y-1.5"><Label htmlFor="season-to">До</Label><Input id="season-to" name="endDate" type="date" required /></div>
          <Button type="submit">Добави сезон</Button>
        </form>
      </CardContent>
      <ConfirmDialog
        open={toDelete != null}
        onOpenChange={o => { if (!o) setToDelete(null) }}
        title={`Изтриване на сезон „${toDelete?.name ?? ''}“`}
        description="Цените по сезони за него се изтриват от всички имоти. Действието не може да се върне."
        confirmLabel="Изтрий сезона"
        onConfirm={() => { if (toDelete) removeSeason(toDelete) }}
      />
    </Card>
  )
}
