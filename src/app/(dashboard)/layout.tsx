import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { Header } from '@/components/layout/Header'
import { MobileTabs } from '@/components/properties/MobileTabs'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const isAdmin = user.email === (process.env.ADMIN_EMAIL || '')

  return (
    <div className="flex h-dvh bg-background">
      <AppSidebar isAdmin={isAdmin} />
      <div className="flex min-w-0 flex-col flex-1 overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {children}
        </main>
        <MobileTabs />
      </div>
    </div>
  )
}
