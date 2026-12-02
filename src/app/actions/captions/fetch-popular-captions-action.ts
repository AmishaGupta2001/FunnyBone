'use server'

import { createClient } from '@/utils/supabase/server'

export type FeedSort = 'trending' | 'liked' | 'newest' | 'top100'
export type FeedPeriod = 'today' | '24h' | 'week' | 'month' | 'year' | 'all'
export type FeedType = 'all' | 'image' | 'gif'
export type FeedFilters = {
  sort: FeedSort
  period: FeedPeriod
  type: FeedType
  category: string
  search: string
}

export const fetchPopularCaptionsAction = async (
  limit = 100,
  input: FeedFilters | 'year' | 'past30' | 'week' | 'all' = {
    sort: 'liked',
    period: 'all',
    type: 'all',
    category: 'all',
    search: '',
  }
) => {
  const filters: FeedFilters =
    typeof input === 'string'
      ? {
          sort: 'liked',
          period: input === 'past30' ? 'month' : input,
          type: 'all',
          category: 'all',
          search: '',
        }
      : input
  const supabase = await createClient()
  let query = supabase
    .from('captions')
    .select(`
      id, content, created_datetime_utc, image_id, like_count, category,
      images!inner(id, url, is_common_use, is_public)
    `)
    .eq('images.is_public', true)
    .eq('is_public', true)
    .order(
      filters.sort === 'newest' ? 'created_datetime_utc' : 'like_count',
      { ascending: false },
    )
    .limit(2000)

  if (filters.period !== 'all') {
    const since = new Date()
    if (filters.period === 'today') since.setHours(0, 0, 0, 0)
    else if (filters.period === '24h') since.setHours(since.getHours() - 24)
    else if (filters.period === 'week') since.setDate(since.getDate() - 7)
    else if (filters.period === 'month') since.setMonth(since.getMonth() - 1)
    else since.setFullYear(since.getFullYear() - 1)
    query = query.gte('created_datetime_utc', since.toISOString())
  }
  if (filters.category !== 'all') query = query.eq('category', filters.category)
  if (filters.search.trim())
    query = query.ilike('content', `%${filters.search.trim().replace(/[,%()]/g, ' ')}%`)

  const { data, error } = await query
  if (error) {
    console.error('Error fetching feed captions:', error)
    throw new Error('Failed to fetch captions')
  }

  type Row = {
    id: string
    content: string | null
    image_id: string | null
    like_count: number | null
    category: string | null
    created_datetime_utc: string
    images?: { url?: string | null; is_common_use?: boolean | null } | null
  }
  let captions = ((data ?? []) as Row[]).map((c) => ({
    id: c.id,
    content: c.content ?? '',
    image_id: c.image_id ?? '',
    image_url: c.images?.url ?? '',
    like_count: c.like_count ?? 0,
    is_common_use: c.images?.is_common_use ?? false,
    created_at: c.created_datetime_utc,
    category: c.category ?? null,
  }))
  if (filters.type !== 'all')
    captions = captions.filter((c) =>
      filters.type === 'gif'
        ? /\.gif(?:$|[?#])/i.test(c.image_url)
        : !/\.gif(?:$|[?#])/i.test(c.image_url)
    )

  if (filters.sort === 'trending') {
    const from = new Date(Date.now() - 7 * 86400000).toISOString()
    const { data: votes, error: voteError } = await supabase
      .from('caption_votes')
      .select('caption_id, vote_value, created_datetime_utc')
      .gte('created_datetime_utc', from)
    if (voteError) throw new Error('Failed to calculate trending captions')
    const engagement = new Map<string, number>()
    for (const v of votes ?? [])
      engagement.set(
        v.caption_id,
        (engagement.get(v.caption_id) ?? 0) + (v.vote_value === 1 ? 1 : 0.25)
      )
    captions.sort(
      (a, b) =>
        (engagement.get(b.id) ?? 0) / (1 + (Date.now() - Date.parse(b.created_at)) / 86400000) -
        (engagement.get(a.id) ?? 0) / (1 + (Date.now() - Date.parse(a.created_at)) / 86400000)
    )
  } else if (filters.sort === 'newest')
    captions.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  else
    captions.sort(
      (a, b) => b.like_count - a.like_count || Date.parse(b.created_at) - Date.parse(a.created_at)
    )

  return captions.slice(0, filters.sort === 'top100' ? Math.min(100, limit) : limit)
}
