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
  let query = supabase
    .from('captions')
    .select(`
      id, content, created_datetime_utc, image_id, like_count, category, profile_id,
      images!inner(id, url, is_common_use, is_public)
    `)
    .eq('images.is_public', true)
    .eq('is_public', true)
    .order('created_datetime_utc', { ascending: false })
    .order('id', { ascending: false })

  if (filters.period !== 'all') {
    const since = new Date()
    if (filters.period === 'today') since.setHours(0, 0, 0, 0)
    else if (filters.period === '24h') since.setHours(since.getHours() - 24)
    else if (filters.period === 'week') since.setDate(since.getDate() - 7)
    else if (filters.period === 'month') since.setMonth(since.getMonth() - 1)
    else since.setFullYear(since.getFullYear() - 1)
    query = query.gte('created_datetime_utc', since.toISOString())
  }
  if (filters.search.trim())
    query = query.ilike('content', `%${filters.search.trim().replace(/[,%()]/g, ' ')}%`)

  // Page through the full filtered feed so older posts remain eligible for
  // Trending even when the table contains more rows than PostgREST's row cap.
  const rows: unknown[] = []
  const captionPageSize = 1000
  for (let start = 0; ; start += captionPageSize) {
    const { data: page, error } = await query.range(start, start + captionPageSize - 1)
    if (error) {
      console.error('Error fetching feed captions:', error)
      throw new Error('Failed to fetch captions')
    }
    rows.push(...(page ?? []))
    if (!page || page.length < captionPageSize) break
  }

  type Row = {
    id: string
    content: string | null
    image_id: string | null
    like_count: number | null
    category: string | null
    profile_id: string | null
    created_datetime_utc: string
    images?: { url?: string | null; is_common_use?: boolean | null } | null
  }
  let captions = (rows as Row[]).map((c) => ({
    id: c.id,
    content: c.content ?? '',
    image_id: c.image_id ?? '',
    image_url: c.images?.url ?? '',
    like_count: c.like_count ?? 0,
    is_common_use: c.images?.is_common_use ?? false,
    created_at: c.created_datetime_utc,
    category: c.category ?? null,
    profile_id: c.profile_id ?? null,
  }))
  if (filters.type !== 'all')
    captions = captions.filter((c) =>
      filters.type === 'gif'
        ? /\.gif(?:$|[?#])/i.test(c.image_url)
        : !/\.gif(?:$|[?#])/i.test(c.image_url)
    )

  if (filters.sort === 'trending') {
    // like_count is maintained by the database trigger and represents the
    // lifetime vote total. Recent votes add a decaying boost or penalty.
    // Fetch in pages so Supabase's default row cap cannot silently truncate
    // engagement data (and produce different rankings for different sessions).
    const now = Date.now()
    const from = new Date(now - 7 * 86400000).toISOString()
    const votes: { caption_id: string; vote_value: number; created_datetime_utc: string }[] = []
    const pageSize = 1000
    let canReadRecentVotes = true
    for (let start = 0; ; start += pageSize) {
      const { data: page, error: voteError } = await supabase
        .from('caption_votes')
        .select('caption_id, vote_value, created_datetime_utc')
        .gte('created_datetime_utc', from)
        .order('created_datetime_utc', { ascending: true })
        .range(start, start + pageSize - 1)
      // Lifetime like_count remains usable if RLS hides vote rows from this
      // session. In that case Trending falls back to lifetime ranking.
      if (voteError) {
        console.warn('Recent votes unavailable for Trending; using lifetime scores:', voteError)
        canReadRecentVotes = false
        break
      }
      votes.push(...(page ?? []))
      if (!page || page.length < pageSize) break
    }

    const recentPositiveScores = new Map<string, number>()
    const recentNegativeScores = new Map<string, number>()
    for (const vote of canReadRecentVotes ? votes : []) {
      const ageDays = Math.max(0, (now - Date.parse(vote.created_datetime_utc)) / 86400000)
      // A three day half-life gives recent activity a boost without making
      // inactivity a reason to remove a historically popular caption.
      const weight = Math.pow(0.5, ageDays / 3)
      if (vote.vote_value === 1)
        recentPositiveScores.set(
          vote.caption_id,
          (recentPositiveScores.get(vote.caption_id) ?? 0) + weight
        )
      else if (vote.vote_value === -1)
        recentNegativeScores.set(
          vote.caption_id,
          (recentNegativeScores.get(vote.caption_id) ?? 0) + weight
        )
    }
    const scores = new Map(captions.map((caption) => [
      caption.id,
      // like_count is the lifetime net (positive minus negative votes).
      // Recent downvotes have a small penalty floor for low scoring posts and
      // can reduce positive lifetime scores by at most 50%, so they cannot
      // erase historical popularity.
      caption.like_count +
        (recentPositiveScores.get(caption.id) ?? 0) -
        Math.min(
          recentNegativeScores.get(caption.id) ?? 0,
          Math.max(0.5, Math.max(0, caption.like_count) * 0.5)
        ),
    ]))
    captions = captions.sort((a, b) =>
        (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) ||
        Date.parse(b.created_at) - Date.parse(a.created_at) ||
        a.id.localeCompare(b.id)
      )
  } else {
    // Latest is strictly creation time; tie breaking only stabilizes equal timestamps.
    captions.sort((a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id)
    )
  }

  return limit === null ? captions : captions.slice(0, limit)
}
