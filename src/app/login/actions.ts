'use server'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { safeNext } from '@/lib/app-url'

export async function login(formData: FormData) {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  })
  if (error) return { error: error.message }
  redirect(safeNext(formData.get('next')) ?? '/dashboard')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
