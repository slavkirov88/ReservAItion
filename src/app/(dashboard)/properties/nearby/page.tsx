'use client'
import { useEffect, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { PlacesEditor } from '@/components/properties/setup/PlacesEditor'
import { Skeleton } from '@/components/ui/skeleton'

type City = { key: string; label: string }

export default function NearbyPage() {
  const [cities, setCities] = useState<City[] | null>(null)
  const [city, setCity] = useState('')

  useEffect(() => {
    fetch('/api/hub/places')
      .then(r => (r.ok ? r.json() : { cities: [] }))
      .then((d: { cities: City[] }) => { setCities(d.cities); if (d.cities[0]) setCity(d.cities[0].key) })
      .catch(() => setCities([]))
  }, [])

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader
        title="Наоколо"
        description="Ресторанти, плажове, забележителности, магазини и аптеки. Пишеш веднъж за града и всички имоти в него ги показват на гостите. Превежда се автоматично."
      />
      {cities === null && <Skeleton className="h-40 w-full" />}
      {cities !== null && cities.length === 0 && (
        <EmptyState title="Няма имоти с попълнен град" hint="Попълни „Град“ в данните на имота." action={{ label: 'Имоти', href: '/properties/setup' }} />
      )}
      {cities && cities.length > 0 && (
        <>
          {cities.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {cities.map(c => (
                <button key={c.key} type="button" onClick={() => setCity(c.key)}
                  className={`rounded-full border px-3 py-1.5 text-sm ${c.key === city ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          {city && <PlacesEditor key={city} scope={{ city }} />}
        </>
      )}
    </div>
  )
}
