'use client'

import { useActionState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { changePassword, type PasswordState } from '@/app/(dashboard)/settings/profile/password-action'
import { PASSWORD_MIN } from '@/lib/password'

export function PasswordCard() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, undefined)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { if (state?.ok) form.current?.reset() }, [state])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Смяна на парола</CardTitle>
        <CardDescription>Новата парола важи от следващия вход на всяко устройство.</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={form} action={action} className="flex max-w-sm flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pw-current">Сегашна парола</Label>
            <Input id="pw-current" name="current" type="password" required autoComplete="current-password" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pw-next">Нова парола</Label>
            <Input id="pw-next" name="next" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" />
            <span className="text-xs text-muted-foreground">Поне {PASSWORD_MIN} знака.</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pw-repeat">Нова парола отново</Label>
            <Input id="pw-repeat" name="repeat" type="password" required minLength={PASSWORD_MIN} autoComplete="new-password" />
          </div>
          {state?.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
          {state?.ok && <p role="status" className="text-sm text-emerald-500">Паролата е сменена.</p>}
          <Button type="submit" disabled={pending} className="self-start">{pending ? 'Сменям…' : 'Смени паролата'}</Button>
        </form>
      </CardContent>
    </Card>
  )
}
