'use client'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { AvailabilitySearch } from '@/components/properties/AvailabilitySearch'

export default function SearchPage() {
  return (
    <div className="space-y-6">
      <PropertiesNav />
      <PageHeader title="Свободни" />
      <AvailabilitySearch />
    </div>
  )
}
