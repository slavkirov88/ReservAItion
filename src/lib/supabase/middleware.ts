import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl
  const isAuthPage = pathname.startsWith('/login') || pathname.startsWith('/register')
  // `/api/ical/<public_api_key>` is the calendar feed Booking.com, Airbnb and
  // Google Calendar fetch unauthenticated. It was missing from this list, so the
  // feed answered every external fetch with a 307 to /login and served HTML
  // instead of text/calendar. Same pattern as /api/widget and /api/chat: the
  // key in the URL is the credential, not the session.
  const isPublicApi = pathname.startsWith('/api/public') || pathname.startsWith('/api/widget') || pathname.startsWith('/api/chat') || pathname.startsWith('/api/vapi') || pathname.startsWith('/api/stripe/webhook') || pathname.startsWith('/api/debug') || pathname.startsWith('/api/cron') || pathname.startsWith('/api/ical') || pathname.startsWith('/api/lead') || pathname.startsWith('/api/landing-chat') || pathname.startsWith('/api/hub-ical/') || pathname.startsWith('/api/g/') || pathname.startsWith('/api/crm/guest-inquiry') || pathname.startsWith('/api/crm/owner-lead') || pathname.startsWith('/api/pwa/') || pathname.startsWith('/api/v/')
  // Pages a stranger has to be able to open: the landing page, the demo we put
  // in front of hoteliers, and the policy pages Stripe requires to be public.
  const isPublicPage = pathname === '/'
    || pathname === '/manifest.webmanifest'
    || pathname.startsWith('/demo')
    || pathname.startsWith('/razgovor')
    || pathname.startsWith('/terms')
    || pathname.startsWith('/privacy')
    || pathname.startsWith('/refund-policy')
    || pathname.startsWith('/v/')
    || pathname.startsWith('/g/')
    || pathname.startsWith('/p/')

  if (!user && !isAuthPage && !isPublicApi && !isPublicPage) {
    const login = new URL('/login', request.url)
    // Връщане към страницата след входа (линк от Телеграм към резервация).
    if (!pathname.startsWith('/api/') && pathname !== '/dashboard') login.searchParams.set('next', pathname + request.nextUrl.search)
    return NextResponse.redirect(login)
  }

  if (user && isAuthPage) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Admin bypasses all gates
  const isAdmin = user?.email === (process.env.ADMIN_EMAIL || '')

  // Onboarding + subscription gate
  if (user && !isAdmin && !isPublicApi && !isAuthPage && !isPublicPage && pathname !== '/onboarding' && !pathname.startsWith('/api/onboarding') && !pathname.startsWith('/api/stripe')) {
    const { data: tenant } = await supabase
      .from('tenants')
      .select('subscription_status, trial_ends_at')
      .eq('owner_id', user.id)
      .single()

    if (!tenant) {
      return NextResponse.redirect(new URL('/onboarding', request.url))
    }

    if (pathname !== '/subscription') {
      const isTrialExpired = tenant.subscription_status === 'trial' &&
        new Date(tenant.trial_ends_at) < new Date()
      const isCancelled = tenant.subscription_status === 'cancelled'

      if (isTrialExpired || isCancelled) {
        return NextResponse.redirect(new URL('/subscription', request.url))
      }
    }
  }

  return supabaseResponse
}
