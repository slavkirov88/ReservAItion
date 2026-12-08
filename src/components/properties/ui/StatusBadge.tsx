import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { statusClass, statusLabel } from '@/lib/hub/status'

/** `status` е ключ от src/lib/hub/status.ts; `label` презаписва стандартния етикет. */
export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  return <Badge variant="outline" className={cn(statusClass(status), className)}>{label ?? statusLabel(status)}</Badge>
}
