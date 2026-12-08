import Link from 'next/link'
import type { ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function EmptyState({ title, hint, action, className }: {
  title: string
  hint?: string
  action?: { label: string; href?: string; onClick?: () => void }
  className?: string
}) {
  let button: ReactNode = null
  if (action?.href) button = <Link href={action.href} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{action.label}</Link>
  else if (action?.onClick) button = <button type="button" onClick={action.onClick} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{action.label}</button>
  return (
    <div className={cn('flex flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-6 text-center', className)}>
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {button && <div className="mt-2">{button}</div>}
    </div>
  )
}
