'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { ConfirmDialog } from './ConfirmDialog'
import { CopyButton } from './CopyButton'
import { errorOf, sendJson, type Prop, type ShareLink } from './shared'

const KINDS = [{ value: 'cleaner', label: 'Чистачка' }, { value: 'owner', label: 'Собственик' }]

export function ShareLinksCard({ props, links, origin, onChanged }: { props: Prop[]; links: ShareLink[]; origin: string; onChanged: () => void }) {
  const [kind, setKind] = useState('cleaner')
  const [toDelete, setToDelete] = useState<ShareLink | null>(null)

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const err = await sendJson('/api/hub/links', 'POST', {
      kind, label: String(f.get('label') ?? ''),
      propertyIds: f.getAll('ids').map(String), groupLabel: String(f.get('group') ?? '').trim() || null,
    })
    if (err) { toast.error(err); return }
    form.reset()
    toast.success('Линкът е създаден')
    onChanged()
  }

  async function remove(l: ShareLink) {
    try {
      const r = await fetch(`/api/hub/links?id=${encodeURIComponent(l.id)}`, { method: 'DELETE' })
      if (r.ok) toast.success('Линкът е изтрит'); else toast.error(await errorOf(r))
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Линкове за чистачка и собственик</CardTitle>
        <CardDescription>Само за четене. Избери имоти или група; ако не избереш нищо, линкът показва всички имоти.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-3" onSubmit={create}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Вид</Label>
              <Select value={kind} onValueChange={v => setKind(v ?? 'cleaner')} items={KINDS}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{KINDS.map(k => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="share-label">Име</Label><Input id="share-label" name="label" /></div>
            <div className="space-y-1.5"><Label htmlFor="share-group">Група</Label><Input id="share-group" name="group" placeholder="по желание" /></div>
          </div>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <legend className="mb-1 text-sm font-medium">Имоти</legend>
            {props.map(p => <label key={p.id} className="flex items-center gap-1.5"><input type="checkbox" name="ids" value={p.id} /> {p.name}</label>)}
          </fieldset>
          <Button type="submit">Създай линк</Button>
        </form>
        {links.length === 0 ? (
          <EmptyState title="Още няма линкове" />
        ) : (
          <ul className="divide-y rounded-lg border">
            {links.map(l => {
              const url = `${origin}/v/${l.token}`
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="font-medium">{l.kind === 'cleaner' ? 'Чистачка' : 'Собственик'}: {l.label || '(без име)'}</span>
                  <span className="min-w-0 flex-1 break-all text-muted-foreground">{url}</span>
                  <CopyButton text={url} />
                  <Button variant="destructive" size="sm" onClick={() => setToDelete(l)}>Изтрий</Button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
      <ConfirmDialog
        open={toDelete != null}
        onOpenChange={o => { if (!o) setToDelete(null) }}
        title="Изтриване на линк"
        description="Старият адрес спира да работи."
        confirmLabel="Изтрий линка"
        onConfirm={() => { if (toDelete) remove(toDelete) }}
      />
    </Card>
  )
}
