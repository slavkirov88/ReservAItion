import { cn } from '@/lib/utils'
import { formatEur } from '@/lib/hub/status'

export function Money({ value, align, className }: { value: number | null | undefined; align?: 'right'; className?: string }) {
  if (value == null || !Number.isFinite(value)) return <span className={cn('font-mono tabular-nums text-muted-foreground', align === 'right' && 'block text-right', className)}>-</span>
  return (
    <span className={cn('font-mono tabular-nums', value < 0 && 'text-red-400', align === 'right' && 'block text-right', className)}>
      {formatEur(value)}
    </span>
  )
}
