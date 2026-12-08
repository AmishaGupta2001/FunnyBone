'use server'

import { createClient } from '@/utils/supabase/server'

export type FeedSort = 'trending' | 'newest'
export type FeedPeriod = 'today' | '24h' | 'week' | 'month' | 'year' | 'all'
export type FeedType = 'all' | 'image' | 'gif'
export type FeedFilters = {
  sort: FeedSort
  period: FeedPeriod
  type: FeedType
  search: string
}

type PopularCaptionRow = {
  id: string
  content: string | null
  image_id: string | null
  image_url: string | null
  like_count: number | string | null
  is_common_use: boolean | null
  created_at: string
  category: string | null
  profile_id: string | null
}

export const fetchPopularCaptionsAction = async (
  limit: number | null = 100,
  input: FeedFilters | 'year' | 'past30' | 'week' | 'all' = {
    sort: 'trending',
    period: 'all',
    type: 'all',
    search: '',
  }
) => {
  const filters: FeedFilters =
    typeof input === 'string'
      ? {
          sort: 'trending',
          period: input === 'past30' ? 'month' : input,
          type: 'all',
          search: '',
        }
      : input

  const supabase = await createClient()

  let since: string | null = null
  if (filters.period !== 'all') {
    const d = new Date()
    if (filters.period === 'today') d.setHours(0, 0, 0, 0)
    else if (filters.period === '24h') d.setHours(d.getHours() - 24)
    else if (filters.period === 'week') d.setDate(d.getDate() - 7)
    else if (filters.period === 'month') d.setMonth(d.getMonth() - 1)
    else d.setFullYear(d.getFullYear() - 1)
    since = d.toISOString()
  }

  // Ranking, filtering and limiting all happen in Postgres now.
  const { data, error } = await supabase.rpc('fetch_popular_captions', {
    p_limit: limit,
    p_since: since,
    p_search: filters.search.trim().replace(/[,%()]/g, ' '),
    p_sort: filters.sort,
    p_type: filters.type,
  })
  if (error) {
    console.error('Error fetching feed captions:', error)
    throw new Error('Failed to fetch captions')
  }

  return ((data ?? []) as PopularCaptionRow[]).map((c) => ({
    id: c.id,
    content: c.content ?? '',
    image_id: c.image_id ?? '',
    image_url: c.image_url ?? '',
    like_count: Number(c.like_count ?? 0),
    is_common_use: c.is_common_use ?? false,
    created_at: c.created_at,
    category: c.category ?? null,
    profile_id: c.profile_id ?? null,
  }))
}