import {
  fetchPopularCaptionsAction,
  type FeedFilters,
} from '@/app/actions/captions/fetch-popular-captions-action'
import { fetchUserCaptionVotesAction } from '@/app/actions/captions'
import { checkAuthStatusAction } from '@/app/actions/auth/check-auth-status'
import PopularCaptionsPageClient from '@/components/popular-captions-page-client'

type PopularCaptionsFilter = 'all' | 'year' | 'past30' | 'week'

type PopularCaption = {
  id: string
  content: string
  image_url: string
  like_count: number
  is_common_use: boolean
  created_at: string
  category?: string | null
}

interface PopularCaptionsPageProps {
  initialFilter?: PopularCaptionsFilter
  pastWeekHref?: string
  pastMonthHref?: string
  pastYearHref?: string
  allTimeHref?: string
}

export default async function PopularCaptionsPage({
  initialFilter = 'week',
  pastWeekHref,
  pastMonthHref,
  pastYearHref,
  allTimeHref,
}: PopularCaptionsPageProps) {
  // Captions and the auth check don't depend on each other, so run them together.
  const [captions, auth] = await Promise.all([
    fetchPopularCaptionsAction(200, {
      sort: 'trending',
      period: initialFilter === 'past30' ? 'month' : initialFilter,
      type: 'all',
      search: '',
    } as FeedFilters) as Promise<PopularCaption[]>,
    checkAuthStatusAction(),
  ])
  const isAuthenticated = auth.isAuthenticated && !auth.isAnonymous

  let initialUserVotes: Record<string, 1 | -1 | null> = {}
  if (isAuthenticated && captions.length > 0) {
    const captionIds = captions.map((caption) => caption.id)
    initialUserVotes = await fetchUserCaptionVotesAction(captionIds)
  }

  return (
    <PopularCaptionsPageClient
      initialPeriod={initialFilter === 'past30' ? 'month' : initialFilter}
      pastWeekHref={pastWeekHref}
      pastMonthHref={pastMonthHref}
      pastYearHref={pastYearHref}
      allTimeHref={allTimeHref}
      initialCaptions={captions}
      initialUserVotes={initialUserVotes}
      initialIsAuthenticated={isAuthenticated}
    />
  )
}