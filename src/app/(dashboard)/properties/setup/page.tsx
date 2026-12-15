'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SeasonsCard } from '@/components/properties/setup/SeasonsCard'
import { PromosCard } from '@/components/properties/setup/PromosCard'
import { ShareLinksCard } from '@/components/properties/setup/ShareLinksCard'
import { errorOf, useOrigin, sendJson, type Prop, type Season, type ShareLink } from '@/components/properties/setup/shared'
import { channelHealth, seasonsMissingRate, type ChannelHealth } from '@/lib/hub/setup-view'
import { cn } from '@/lib/utils'

const HEALTH_CLASS: Record<ChannelHealth, string> = {
  ok: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  stale: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  failing: 'bg-red-500/15 text-red-300 border-red-500/30',
  none: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
}
const HEALTH_TEXT: Record<ChannelHealth, string> = { ok: 'синхронизиран', stale: 'остаряла синхронизация', failing: 'проблем', none: 'няма линк' }

function SyncChip({ name, health }: { name: string; health: ChannelHealth }) {
  return <Badge variant="outline" className={cn(HEALTH_CLASS[health])}>{name}: {HEALTH_TEXT[health]}</Badge>
}

export default function SetupPage() {
  const [props, setProps] = useState<Prop[]>([])
  const [links, setLinks] = useState<ShareLink[]>([])
  const [seasons, setSeasons] = useState<Season[]>([])
  const [loaded, setLoaded] = useState(false)
  const [version, setVersion] = useState(0)
  const origin = useOrigin()
  const [addOpen, setAddOpen] = useState(false)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let cancelled = false
    Promise.all([fetch('/api/hub/properties'), fetch('/api/hub/links'), fetch('/api/hub/seasons')])
      .then(async ([p, l, se]) => {
        if (cancelled) return
        if (p.ok) setProps((await p.json()).properties ?? []); else toast.error(await errorOf(p))
        if (cancelled) return
        if (l.ok) setLinks((await l.json()).links ?? []); else toast.error(await errorOf(l))
        if (cancelled) return
        if (se.ok) setSeasons((await se.json()).seasons ?? []); else toast.error(await errorOf(se))
        if (!cancelled) { setNow(new Date()); setLoaded(true) }
      })
      .catch(() => { if (!cancelled) toast.error('Неуспешно зареждане') })
    return () => { cancelled = true }
  }, [version])

  const reload = () => setVersion(v => v + 1)

  async function addProperty(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const err = await sendJson('/api/hub/properties', 'POST', { name: String(f.get('name') ?? '').trim(), groupLabel: String(f.get('group') ?? '').trim() || null })
    if (err) { toast.error(err); return }
    form.reset()
    setAddOpen(false)
    toast.success('Имотът е добавен')
    reload()
  }

  return (
    <div className="space-y-6">
      <PropertiesNav />
      <PageHeader
        title="Имоти и настройки"
        description="Данни, цени и връзки с Booking и Airbnb за всеки имот."
        actions={<Button onClick={() => setAddOpen(true)}>Добави имот</Button>}
      />

      {loaded && props.length === 0 && (
        <EmptyState title="Още няма имоти" hint="Добави първия си имот, за да зададеш цени и връзки." action={{ label: 'Добави имот', onClick: () => setAddOpen(true) }} />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {props.map(p => {
          const place = [p.group_label, p.city, p.building].filter(Boolean).join(' · ')
          const missing = seasonsMissingRate(seasons, p.seasonRates)
          const priced = seasons.length - missing.length
          const get = (c: 'booking' | 'airbnb') => p.channel_links?.find(l => l.channel === c)
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
                {place && <CardDescription>{place}</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <SyncChip name="Booking" health={channelHealth(get('booking'), now)} />
                  <SyncChip name="Airbnb" health={channelHealth(get('airbnb'), now)} />
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
                  <dt className="text-muted-foreground">Основна нощна цена</dt>
                  <dd>{p.nightlyRate == null ? <span className="text-amber-300">не е зададена</span> : <Money value={p.nightlyRate} />}</dd>
                  <dt className="text-muted-foreground">Цени по сезони</dt>
                  <dd className={cn(seasons.length > 0 && missing.length > 0 && 'text-amber-300')}>{seasons.length === 0 ? 'няма сезони' : `${priced} от ${seasons.length}`}</dd>
                  <dt className="text-muted-foreground">Процент на управителя</dt>
                  <dd>{p.managementFeePct == null ? <span className="text-amber-300">няма процент</span> : `${p.managementFeePct} %`}</dd>
                  <dt className="text-muted-foreground">Домашни любимци</dt>
                  <dd>{p.petsAllowed ? 'да' : 'не'}</dd>
                </dl>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href={`/properties/setup/${p.id}`} className={buttonVariants({ size: 'sm' })}>Данни и цени</Link>
                  <Link href={`/properties/setup/${p.id}?tab=links`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>Връзки</Link>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <SeasonsCard seasons={seasons} onChanged={reload} />
      <PromosCard seasons={seasons} />
      <ShareLinksCard props={props} links={links} origin={origin} onChanged={reload} />

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <form onSubmit={addProperty} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Нов имот</DialogTitle>
              <DialogDescription>След добавянето отвори „Данни и цени“, за да попълниш останалото.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5"><Label htmlFor="new-name">Име</Label><Input id="new-name" name="name" required /></div>
            <div className="space-y-1.5"><Label htmlFor="new-group">Група (напр. Приморско)</Label><Input id="new-group" name="group" /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Отказ</Button>
              <Button type="submit">Добави</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
