import type { ReactNode } from 'react'
import { Toaster } from '@/components/ui/sonner'

export default function PropertiesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="top-center" richColors />
    </>
  )
}
