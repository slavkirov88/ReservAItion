'use client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { copyText } from './shared'

export function CopyButton({ text, label = 'Копирай' }: { text: string; label?: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={async () => {
      if (await copyText(text)) toast.success('Копирано'); else toast.error('Не успях да копирам')
    }}>{label}</Button>
  )
}
