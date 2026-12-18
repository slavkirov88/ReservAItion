'use client'
import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DataTab } from '@/components/properties/setup/DataTab'
import { PricesTab } from '@/components/properties/setup/PricesTab'
import { GuestTab } from '@/components/properties/setup/GuestTab'
import { LinksTab } from '@/components/properties/setup/LinksTab'
import { CopyToPanel } from '@/components/properties/setup/CopyToPanel'
import { errorOf, useOrigin, type Prop, type Season } from '@/components/properties/setup/shared'

const TABS = ['data', 'prices', 'guest', 'links']

function PropertySettings() {
  const { id } = useParams<{ id: string }>()
  const search = useSearchParams()
  const initialTab = TABS.includes(search.get('tab') ?? '') ? (search.get('tab') as string) : 'data'
  const [tab, setTab] = useState(initialTab)
  const [prop, setProp] = useState<Prop | null>(null)
  const [allProps, setAllProps] = useState<Prop[]>([])
  const [seasons, setSeasons] = useState<Season[]>([])
  const [loaded, setLoaded] = useState(false)
  const origin = useOrigin()

  const [version, setVersion] = useState(0)
  const load = useCallback(() => setVersion(v => v + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([fetch('/api/hub/properties'), fetch('/api/hub/seasons')])
      .then(async ([p, se]) => {
        if (cancelled) return
        if (p.ok) {
          const list = ((await p.json()).properties as Prop[]) ?? []
          setAllProps(list)
          setProp(list.find(x => x.id === id) ?? null)
        } else toast.error(await errorOf(p))
        if (cancelled) return
        if (se.ok) setSeasons((await se.json()).seasons ?? []); else toast.error(await errorOf(se))
        if (!cancelled) setLoaded(true)
      })
      .catch(() => { if (!cancelled) { toast.error('Неуспешно зареждане'); setLoaded(true) } })
    return () => { cancelled = true }
  }, [id, version])

  return (
    <div className="space-y-6">
      <PropertiesNav />
      <PageHeader
        title={prop?.name ?? 'Имот'}
        description={prop ? [prop.group_label, prop.city].filter(Boolean).join(' · ') || undefined : undefined}
        actions={<Link href="/properties/setup" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Всички имоти</Link>}
      />
      {loaded && !prop && <EmptyState title="Имотът не е намерен" action={{ label: 'Към имотите', href: '/properties/setup' }} />}
      {prop && allProps.length > 1 && <CopyToPanel p={prop} others={allProps.filter(x => x.id !== prop.id)} />}
      {prop && (
        <Tabs value={tab} onValueChange={v => setTab(String(v))}>
          <TabsList>
            <TabsTrigger value="data">Данни</TabsTrigger>
            <TabsTrigger value="prices">Цени и сезони</TabsTrigger>
            <TabsTrigger value="guest">За госта</TabsTrigger>
            <TabsTrigger value="links">Връзки</TabsTrigger>
          </TabsList>
          <TabsContent value="data" keepMounted><DataTab p={prop} onSaved={load} groups={[...new Set(allProps.map(x => (x.group_label ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'bg'))} /></TabsContent>
          <TabsContent value="prices" keepMounted><PricesTab p={prop} seasons={seasons} others={allProps.filter(x => x.id !== prop.id)} onSaved={load} /></TabsContent>
          <TabsContent value="guest" keepMounted><GuestTab p={prop} others={allProps.filter(x => x.id !== prop.id)} /></TabsContent>
          <TabsContent value="links" keepMounted><LinksTab p={prop} origin={origin} onSaved={load} /></TabsContent>
        </Tabs>
      )}
    </div>
  )
}

export default function PropertySettingsPage() {
  return <Suspense><PropertySettings /></Suspense>
}
