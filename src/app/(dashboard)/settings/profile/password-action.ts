'use server'
import { createClient } from '@/lib/supabase/server'
import { passwordProblem } from '@/lib/password'

export type PasswordState = { error?: string; ok?: boolean } | undefined

/** Смяна на паролата: първо проверява сегашната, за да не може да я смени някой с отворена сесия. */
export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const current = String(formData.get('current') ?? '')
  const next = String(formData.get('next') ?? '')
  const repeat = String(formData.get('repeat') ?? '')
  const problem = passwordProblem(current, next, repeat)
  if (problem) return { error: problem }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return { error: 'Не си вписан. Влез отново.' }

  const check = await supabase.auth.signInWithPassword({ email: user.email, password: current })
  if (check.error) return { error: 'Сегашната парола не е вярна.' }

  const { error } = await supabase.auth.updateUser({ password: next })
  if (error) return { error: 'Не успях да сменя паролата. Опитай пак.' }
  return { ok: true }
}
