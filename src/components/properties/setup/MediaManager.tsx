'use client'
import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createClient } from '@/lib/supabase/client'
import { MAX_MEDIA_BYTES, MEDIA_BUCKET, SECTION_LABELS, type MediaItem, type MediaSection } from '@/lib/hub/guest-media'
import { errorOf } from './shared'

const MAX_SIDE = 1600

/** Смалява снимката в браузъра до 1600 px (JPEG). При неуспех връща оригинала. */
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.82))
    return blob ?? file
  } catch {
    return file
  }
}

type Item = MediaItem & { position: number }

/** Снимки и клипове за един раздел на страницата за госта. Записва веднага, без „Запази“. */
export function MediaManager({ ownerType = 'property', ownerId, section, items, onChanged, title }: {
  ownerType?: 'property' | 'appliance' | 'place'; ownerId: string; section: MediaSection | null; items: Item[]; onChanged: () => void; title?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [captions, setCaptions] = useState<Record<string, string>>({})

  async function upload(files: FileList) {
    for (const [n, file] of [...files].entries()) {
      setBusy(`Качвам ${n + 1} от ${files.length}…`)
      try {
        const blob = await shrinkImage(file)
        const mime = blob.type || file.type
        if (blob.size > MAX_MEDIA_BYTES) { toast.error(`${file.name}: над 50 MB. Скъси клипа до около 1 минута.`); continue }
        const r1 = await fetch('/api/hub/media/upload-url', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ownerType, ownerId, section, mime, size: blob.size }),
        })
        if (!r1.ok) { toast.error(`${file.name}: ${await errorOf(r1)}`); continue }
        const { path, token } = await r1.json() as { path: string; token: string }
        const { error } = await createClient().storage.from(MEDIA_BUCKET).uploadToSignedUrl(path, token, blob, { contentType: mime })
        if (error) { toast.error(`${file.name}: качването не успя`); continue }
        const r2 = await fetch('/api/hub/media', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ownerType, ownerId, section, path, size: blob.size }),
        })
        if (!r2.ok) toast.error(`${file.name}: ${await errorOf(r2)}`)
      } catch {
        toast.error(`${file.name}: грешка при връзката`)
      }
    }
    setBusy(null)
    if (input.current) input.current.value = ''
    onChanged()
  }

  const saveCaption = useCallback(async (id: string) => {
    const before = items.find(i => i.id === id)?.caption ?? ''
    const caption = captions[id] ?? before
    if (caption.trim() === before) return
    const r = await fetch(`/api/hub/media/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caption }) })
    if (!r.ok) { toast.error(await errorOf(r)); return }
    const d = await r.json() as { warning: string | null }
    if (d.warning) toast.warning(d.warning); else toast.success('Надписът е запазен и преведен')
    setCaptions(c => { const n = { ...c }; delete n[id]; return n })
    onChanged()
  }, [captions, items, onChanged])

  async function remove(id: string) {
    if (!window.confirm('Да изтрия ли файла?')) return
    const r = await fetch(`/api/hub/media/${id}`, { method: 'DELETE' })
    if (!r.ok) { toast.error(await errorOf(r)); return }
    onChanged()
  }

  async function move(index: number, dir: -1 | 1) {
    const ids = items.map(i => i.id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    const r = await fetch('/api/hub/media/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
    if (!r.ok) toast.error(await errorOf(r))
    onChanged()
  }

  return (
    <div className="space-y-3 sm:col-span-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{title ?? (section ? `Снимки и клипове: ${SECTION_LABELS[section]}` : 'Снимки и клипове')}</p>
        <input ref={input} type="file" accept="image/*,video/*" multiple className="hidden" onChange={e => { if (e.target.files?.length) upload(e.target.files) }} />
        <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => input.current?.click()}>{busy ?? '+ Снимка/клип'}</Button>
      </div>
      {items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((m, i) => (
            <div key={m.id} className="space-y-2 rounded-lg border p-2">
              {m.kind === 'video'
                ? <video src={m.url} controls playsInline preload="metadata" className="aspect-video w-full rounded bg-black object-contain" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={m.url} alt={m.caption} className="aspect-video w-full rounded bg-black object-contain" />}
              <Input aria-label="Надпис" placeholder="Надпис (по избор)" maxLength={300} value={captions[m.id] ?? m.caption}
                onChange={e => setCaptions(c => ({ ...c, [m.id]: e.target.value }))} onBlur={() => saveCaption(m.id)} />
              {m.captionEn && <p className="text-xs text-muted-foreground">EN: {m.captionEn}</p>}
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Нагоре">↑</Button>
                <Button type="button" variant="ghost" size="sm" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Надолу">↓</Button>
                <Button type="button" variant="ghost" size="sm" className="ml-auto text-red-400" onClick={() => remove(m.id)}>Изтрий</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
