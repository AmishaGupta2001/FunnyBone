import { NextResponse } from 'next/server'

import { createClient } from '@/utils/supabase/server'

type TokenPayload = {
  role?: string
  'https://hasura.io/jwt/claims'?: {
    'x-hasura-role'?: string
    [key: string]: unknown
  }
  [key: string]: unknown
}

function decodeJwtPayload(token: string): TokenPayload | null {
  const [, payload] = token.split('.')
  if (!payload) return null
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const decoded = Buffer.from(padded, 'base64').toString('utf-8')
    return JSON.parse(decoded) as TokenPayload
  } catch {
    return null
  }
}

export async function GET() {
  const supabase = await createClient()

  // getUser validates the cookie session and refreshes an expired access token.
  // Server clients disable background refresh, so getSession alone can return a
  // stale token that the caption API will reject.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return NextResponse.json({ error: 'Not authenticated' }, {
      status: 401,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession()

  if (error) {
    return NextResponse.json({ error: 'Unable to read the current session' }, {
      status: 500,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  if (!session || session.user.id !== user.id) {
    return NextResponse.json({ error: 'Not authenticated' }, {
      status: 401,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  const isAnonymous = user?.is_anonymous || user?.app_metadata?.provider === 'anonymous'
  const payload = decodeJwtPayload(session.access_token)
  const hasuraClaims = payload?.['https://hasura.io/jwt/claims']
  const role = payload?.role ?? hasuraClaims?.['x-hasura-role']

  if (session.access_token === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return NextResponse.json({ error: 'User session required' }, {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  if (role === 'anon') {
    return NextResponse.json({ error: 'User session required' }, {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  if (isAnonymous) {
    return NextResponse.json({ error: 'User session required' }, {
      status: 403,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  return NextResponse.json({
    accessToken: session.access_token,
    userId: user.id,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
