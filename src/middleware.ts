import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { getSupabaseAuthCookieOptions } from '@/utils/supabase/authCookies'
import { type NextRequest, NextResponse } from 'next/server'

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  if (pathname === '/start' || pathname.startsWith('/start/')) {
    const url = request.nextUrl.clone()
    url.pathname = pathname.replace(/^\/start/, '/new')
    return NextResponse.redirect(url)
  }

  const response = NextResponse.next()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getSupabaseAuthCookieOptions(process.env.NEXT_PUBLIC_SUPABASE_URL!),
      cookies: {
        getAll() {
          return request.cookies.getAll().map((cookie) => ({
            name: cookie.name,
            value: cookie.value,
          }))
        },
        setAll(
          cookies: {
            name: string
            value: string
            options: CookieOptions
          }[]
        ) {
          cookies.forEach(({ name, value, options }) => {
            response.cookies.set({
              name,
              value,
              ...options,
            })
          })
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Skip checks for public routes
  if (
    request.nextUrl.pathname.startsWith('/login') ||
    request.nextUrl.pathname.startsWith('/sign-up') ||
    request.nextUrl.pathname.startsWith('/unauthorized')
  ) {
    return response
  }

  // If no user, allow access to public routes
  if (!user) {
    return response
  }

  // Handle anonymous users
  if (user.is_anonymous) {
    if (request.nextUrl.pathname === '/new') {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    return response
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    '/new',
  ],
}
