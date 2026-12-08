'use client'

import { useEffect, useRef, useState } from 'react'
import {
  fetchPopularCaptionsAction,
  type FeedFilters,
  type FeedPeriod,
} from '@/app/actions/captions/fetch-popular-captions-action'
import {
  toggleCaptionVoteAction,
  fetchUserCaptionVotesAction,
  insertSaveAction,
  deleteSaveAction,
  fetchSavedCaptionsAction,
} from '@/app/actions/captions'
import { useToast } from '@/hooks/use-toast'
import ShareModal from '@/components/share-modal'
import { IconChevronDown } from '@tabler/icons-react'
import { useRouter } from 'next/navigation'
import { LoginPromptModal } from '@/components/ui/login-prompt-modal'
import { checkAuthStatusAction } from '@/app/actions/auth/check-auth-status'
import { ChevronUp, ChevronDown } from 'lucide-react'
import { LockKeyhole } from 'lucide-react'
import Link from 'next/link'
import { buildCaptionShareUrl } from '@/utils/site-url'
import { BrandImage } from '@/components/brand-image'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { CaptionModal } from '@/components/ui/caption-modal'
import { BookmarkButton } from '@/components/ui/bookmark-button'
import { Top100CaptionImage } from '@/components/top-100-caption-image'
import { updateCaptionCategoryAction } from '@/app/actions/captions/update-caption-category-action'
import { PostDiscoveryActions } from '@/components/ui/post-discovery-actions'

// Functions to load our pregenerated thumbnails
const THUMBNAIL_SIZES = [320, 480, 640, 750, 828, 1080, 1200, 1920, 2048, 3840] as const

const parseImageUrl = (url: string) => {
  // Expects: https://images.domain.com/<userId>/<imageId>.<ext>
  const match = url.match(/https?:\/\/[^\/]+\/([^\/]+)\/([^\/\?]+)\.([^\/\?\s]+)/)

  if (match) {
    const [, userId, imageId, extension] = match
    return { userId, imageId, extension }
  }

  return null
}

const generateThumbnailUrls = (
  baseUrl: string,
  userId: string,
  imageId: string,
  extension: string
) => {
  const basePath = `${baseUrl}/${userId}/${imageId}`

  return {
    original: `${basePath}.${extension}`,
    srcSet: THUMBNAIL_SIZES.map((size) => `${basePath}-${size}.${extension} ${size}w`).join(', '),
    gridUrl: `${basePath}-${THUMBNAIL_SIZES.find((s) => s >= 640) || 640}.${extension}`,
    blurUrl: `${basePath}-640.${extension}`,
  }
}

type PopularCaption = {
  id: string
  content: string
  image_url: string
  like_count: number
  is_common_use: boolean
  created_at: string
  category?: string | null
  profile_id?: string | null
}

interface PopularCaptionsPageClientProps {
  initialPeriod?: FeedPeriod
  pastWeekHref?: string
  pastMonthHref?: string
  pastYearHref?: string
  allTimeHref?: string
  initialCaptions?: PopularCaption[]
  initialUserVotes?: Record<string, 1 | -1 | null>
  initialIsAuthenticated?: boolean
}

const categories = [
  'College & University',
  'Relationships',
  'Work & Career',
  'Pop Culture',
  'Everyday Life',
  'Sarcasm',
  'Dark Humor',
  'Food',
  'Travel',
]

export default function PopularCaptionsPageClient({
  initialPeriod = 'all',
  initialCaptions = [],
  initialUserVotes = {},
  initialIsAuthenticated = false,
}: PopularCaptionsPageClientProps) {
  const [popularCaptions, setPopularCaptions] = useState<PopularCaption[]>(initialCaptions)
  const [userVotes, setUserVotes] = useState<Record<string, 1 | -1 | null>>(initialUserVotes)
  const [isLoading, setIsLoading] = useState(false)

  const dropdownRef = useRef<HTMLDivElement>(null)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [itemsPerPage, setItemsPerPage] = useState(8)
  const [visibleCount, setVisibleCount] = useState(8)

  // This state controls only the Show dropdown.
  const [isShowDropdownOpen, setIsShowDropdownOpen] = useState(false)

  const { toast } = useToast()
  const router = useRouter()

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(initialIsAuthenticated)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [showLoginPrompt, setShowLoginPrompt] = useState(false)
  const [loginPromptAction, setLoginPromptAction] = useState<'save' | 'vote'>('save')
  const [savedCaptions, setSavedCaptions] = useState<string[]>([])
  const isFirstLoad = useRef(true)

  const [sort, setSort] = useState<FeedFilters['sort']>('trending')
  const [period, setPeriod] = useState<FeedFilters['period']>(initialPeriod)
  const [mediaType, setMediaType] = useState<FeedFilters['type']>('all')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    checkAuthStatusAction().then((auth) => {
      setCurrentUserId(auth.userId)
      setIsAuthenticated(auth.isAuthenticated && !auth.isAnonymous)
    })
  }, [])

  useEffect(() => {
    if (selectedIndex !== null && popularCaptions.length === 0) setSelectedIndex(null)
    else if (selectedIndex !== null && selectedIndex >= popularCaptions.length) {
      setSelectedIndex(Math.max(0, popularCaptions.length - 1))
    }
  }, [selectedIndex, popularCaptions.length])

  useEffect(() => {
    const resetFeed = () => {
      setSort('trending')
      setPeriod(initialPeriod)
      setMediaType('all')
      setSearch('')
      setVisibleCount(itemsPerPage)
      setSelectedIndex(null)
    }
    window.addEventListener('funnybone:reset-feed', resetFeed)
    return () => window.removeEventListener('funnybone:reset-feed', resetFeed)
  }, [initialPeriod, itemsPerPage])

  // Close the Show dropdown when the user clicks outside it.
  useEffect(() => {
    if (!isShowDropdownOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        !dropdownRef.current.contains(event.target)
      ) {
        setIsShowDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [isShowDropdownOpen])

  // Fetch captions whenever the selected time filter changes.
  useEffect(() => {
    if (isFirstLoad.current) {
      isFirstLoad.current = false
      return
    }

    const fetchData = async () => {
      try {
        setIsLoading(true)

        const captions = await fetchPopularCaptionsAction(200, {
          sort,
          period,
          type: mediaType,
          search: debouncedSearch,
        })
        const auth = await checkAuthStatusAction()

        setIsAuthenticated(auth.isAuthenticated && !auth.isAnonymous)
        setCurrentUserId(auth.userId)
        setPopularCaptions(captions)

        if (auth.isAuthenticated && !auth.isAnonymous && captions.length > 0) {
          const captionIds = captions.map((caption) => caption.id)
          const votes = await fetchUserCaptionVotesAction(captionIds)

          console.log('Fetched user votes:', votes)
          setUserVotes(votes)

          const saved = await fetchSavedCaptionsAction()
          setSavedCaptions(saved.map((caption) => caption.id))
        } else {
          setUserVotes({})
          setSavedCaptions([])
        }
      } catch (error) {
        console.error('Error fetching data:', error)

        toast({
          title: 'Error',
          description: 'Failed to load captions',
        })
      } finally {
        setIsLoading(false)
      }
    }

    fetchData()
  }, [toast, sort, period, mediaType, debouncedSearch])

  // Fetch saved captions when authentication status changes.
  useEffect(() => {
    const fetchSavedCaptions = async () => {
      if (!isAuthenticated) {
        setSavedCaptions([])
        return
      }

      try {
        const saved = await fetchSavedCaptionsAction()
        setSavedCaptions(saved.map((caption) => caption.id))
      } catch (error) {
        console.error('Error fetching saved captions:', error)
        setSavedCaptions([])
      }
    }

    fetchSavedCaptions()
  }, [isAuthenticated])

  const handleVote = async (captionId: string, voteValue: 1 | -1) => {
    if (!isAuthenticated) {
      setLoginPromptAction('vote')
      setShowLoginPrompt(true)
      return
    }

    const currentVote = userVotes[captionId] ?? null
    const originalVote = currentVote

    const originalCount =
      popularCaptions.find((caption) => caption.id === captionId)?.like_count || 0

    let newVoteValue: 1 | -1 | null

    if (currentVote === voteValue) {
      newVoteValue = null
    } else {
      newVoteValue = voteValue
    }

    let countChange = 0

    if (originalVote === 1 && newVoteValue === null) {
      countChange = -1
    } else if (originalVote === -1 && newVoteValue === null) {
      countChange = 1
    } else if (originalVote === null && newVoteValue === 1) {
      countChange = 1
    } else if (originalVote === null && newVoteValue === -1) {
      countChange = -1
    } else if (originalVote === 1 && newVoteValue === -1) {
      countChange = -2
    } else if (originalVote === -1 && newVoteValue === 1) {
      countChange = 2
    }

    setUserVotes((previous) => ({
      ...previous,
      [captionId]: newVoteValue,
    }))

    setPopularCaptions((previous) =>
      previous.map((caption) =>
        caption.id === captionId
          ? { ...caption, like_count: caption.like_count + countChange }
          : caption
      )
    )

    try {
      await toggleCaptionVoteAction(captionId, voteValue)
    } catch (error) {
      console.error('Error updating vote:', error)

      setUserVotes((previous) => ({
        ...previous,
        [captionId]: originalVote,
      }))

      setPopularCaptions((previous) =>
        previous.map((caption) =>
          caption.id === captionId ? { ...caption, like_count: originalCount } : caption
        )
      )

      toast({
        title: 'Error',
        description: 'Failed to update vote',
      })
    }
  }

  const handleSlideSave = async (captionId: string) => {
    if (!isAuthenticated) {
      setLoginPromptAction('save')
      setShowLoginPrompt(true)
      return
    }

    const originalState = savedCaptions
    const isSaved = savedCaptions.includes(captionId)

    try {
      if (isSaved) {
        setSavedCaptions((previous) => previous.filter((id) => id !== captionId))

        await deleteSaveAction(captionId)
      } else {
        setSavedCaptions((previous) => [...previous, captionId])

        await insertSaveAction(captionId)
      }
    } catch (error) {
      console.error('Error saving/unsaving caption:', error)
      setSavedCaptions(originalState)

      toast({
        title: 'Error',
        description: 'Failed to update favorite.',
      })
    }
  }

  const handleCategoryChange = async (captionId: string, value: string) => {
    const nextCategory = value || null
    const previousCategory =
      popularCaptions.find((caption) => caption.id === captionId)?.category ?? null
    setPopularCaptions((items) =>
      items.map((caption) =>
        caption.id === captionId ? { ...caption, category: nextCategory } : caption
      )
    )
    try {
      await updateCaptionCategoryAction([captionId], nextCategory ?? '')
    } catch (error) {
      setPopularCaptions((items) =>
        items.map((caption) =>
          caption.id === captionId ? { ...caption, category: previousCategory } : caption
        )
      )
      toast({
        title: 'Category not saved',
        description: error instanceof Error ? error.message : 'Could not update category.',
      })
    }
  }

  const handleImageClick = (index: number) => {
    setSelectedIndex(index)
  }

  const handleCloseCarousel = () => {
    setSelectedIndex(null)
  }

  // Keyboard controls for the caption modal.
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectedIndex !== null) {
        handleCloseCarousel()
      }
    }

    const handleArrowKeys = (event: KeyboardEvent) => {
      if (selectedIndex === null || popularCaptions.length === 0) return

      if (event.key === 'ArrowLeft') {
        setSelectedIndex((previous) => {
          if (previous === null) return null

          return previous === 0 ? popularCaptions.length - 1 : previous - 1
        })
      } else if (event.key === 'ArrowRight') {
        setSelectedIndex((previous) => {
          if (previous === null) return null

          return previous === popularCaptions.length - 1 ? 0 : previous + 1
        })
      }
    }

    document.addEventListener('keydown', handleEscape)
    document.addEventListener('keydown', handleArrowKeys)

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.removeEventListener('keydown', handleArrowKeys)
    }
  }, [selectedIndex, popularCaptions.length])

  const loadMore = () => {
    setVisibleCount((previous) => previous + itemsPerPage)
  }

  const handleItemsPerPageChange = (value: string) => {
    const newValue = parseInt(value, 10)

    setItemsPerPage(newValue)
    setVisibleCount(newValue)
  }

  const visibleCaptions = popularCaptions.slice(0, visibleCount)
  const hasMore = visibleCount < popularCaptions.length

  return (
    <>
      <div className="container mx-auto px-1 py-3 sm:px-3 sm:py-6">
        <div className="mx-auto mb-7 w-full max-w-7xl px-4">
          <div
            className="relative overflow-hidden rounded-3xl border border-primary/20
          bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-sm sm:p-8"
          >
            <div
              className="absolute -right-12 -top-16 h-52 w-52 rounded-full
            bg-primary/10 blur-3xl"
            />
            <div
              className="relative flex flex-col gap-5 sm:flex-row sm:items-center
            sm:justify-between"
            >
              <div className="flex items-center gap-4">
                <div className="hidden h-16 w-16 shrink-0 rounded-2xl bg-primary/10 p-2 sm:block">
                  <BrandImage variant="mark" alt="FunnyBone" className="h-full w-full" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                    FunnyBone community
                  </p>
                  <h1
                    className="mt-1 text-2xl font-bold tracking-tight text-foreground
                    sm:text-3xl"
                  >
                    Where pictures get a sense of humor.
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground sm:text-base">
                    Browse the funniest captions, vote for your favorites, or make one from a photo.
                  </p>
                </div>
              </div>
              <Link
                href="/new"
                data-tour="create"
                className="inline-flex h-11 shrink-0 items-center justify-center
              rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground
              shadow-sm transition hover:bg-primary/90"
              >
                Create a meme
              </Link>
            </div>
          </div>
        </div>

        <div
          className="mx-auto mb-7 max-w-7xl space-y-4 rounded-2xl border border-border/70
        bg-card/70 p-4 shadow-sm sm:px-6 sm:py-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div
              data-tour="sort"
              className="flex flex-wrap gap-2"
              role="tablist"
              aria-label="Feed sort"
            >
              {(
                [
                  ['trending', 'Trending'],
                  ['newest', 'Latest'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={sort === value}
                  onClick={() => {
                    setSort(value)
                    setVisibleCount(itemsPerPage)
                  }}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition-all ${sort === value
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-background text-muted-foreground ' +
                      'hover:border-primary hover:text-primary'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              data-tour="search"
              aria-label="Search captions"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setVisibleCount(itemsPerPage)
              }}
              placeholder="Search captions…"
              className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm
              text-foreground placeholder:text-muted-foreground focus-visible:outline-none
              focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-gray-400">
              Time period{' '}
              <select
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value as FeedFilters['period'])
                  setVisibleCount(itemsPerPage)
                }}
                className="ml-2 rounded-lg border border-input bg-background px-3 py-2 text-sm
                text-foreground focus-visible:outline-none focus-visible:ring-2
                focus-visible:ring-ring"
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="24h">Past 24 Hours</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
              </select>
            </label>
            <label className="text-xs text-gray-400">
              Type{' '}
              <select
                value={mediaType}
                onChange={(e) => {
                  setMediaType(e.target.value as FeedFilters['type'])
                  setVisibleCount(itemsPerPage)
                }}
                className="ml-2 rounded-lg border border-input bg-background px-3 py-2 text-sm
                text-foreground focus-visible:outline-none focus-visible:ring-2
                focus-visible:ring-ring"
              >
                <option value="all">All</option>
                <option value="image">Images</option>
                <option value="gif">GIFs</option>
              </select>
            </label>
            {(period !== 'all' || mediaType !== 'all' || search) && (
              <button
                type="button"
                onClick={() => {
                  setPeriod('all')
                  setMediaType('all')
                  setSearch('')
                  setVisibleCount(itemsPerPage)
                }}
                className="text-sm text-primary hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Show items per page */}
        <div className="flex-1 w-full flex flex-col gap-8 p-4 relative">
          <div className="flex justify-end items-center w-full max-w-7xl mx-auto px-4">
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">Show</span>

              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  aria-expanded={isShowDropdownOpen}
                  onClick={() => setIsShowDropdownOpen((open) => !open)}
                  className="flex items-center gap-2 bg-background/30 border border-primary/20
                           rounded-lg px-3 py-1.5 text-sm text-primary
                           hover:border-primary/40 transition-colors duration-200"
                >
                  {itemsPerPage}
                  <IconChevronDown className="w-4 h-4" />
                </button>

                {isShowDropdownOpen && (
                  <div
                    className="absolute right-0 mt-2 w-20 bg-background/90 border
                             border-primary/20 rounded-lg shadow-lg overflow-hidden z-50"
                  >
                    {[8, 12, 16, 24].map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          handleItemsPerPageChange(value.toString())
                          setIsShowDropdownOpen(false)
                        }}
                        className="w-full px-3 py-2 text-sm text-primary hover:bg-primary/10
                                 transition-colors duration-200 text-left"
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <span className="text-sm text-muted-foreground">at a time</span>
            </div>
          </div>
        </div>

        {/* Captions */}
        {visibleCaptions.length === 0 ? (
          <p className="text-center text-gray-400 mt-12 text-lg">No captions found.</p>
        ) : (
          <div
            data-tour="feed"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6"
          >
            {visibleCaptions.map((caption, index) => {
              // Generate thumbnail URLs.
              const info = parseImageUrl(caption.image_url)
              let displayUrl = caption.image_url

              let srcSet: string | undefined

              if (info) {
                const baseUrl = caption.image_url.split('/').slice(0, 3).join('/')

                const thumbnails = generateThumbnailUrls(
                  baseUrl,
                  info.userId,
                  info.imageId,
                  info.extension
                )

                displayUrl = thumbnails.gridUrl
                srcSet = thumbnails.srcSet
              }

              const shareUrl = buildCaptionShareUrl(caption.id)
              const currentVote = userVotes[caption.id] ?? null
              const isUpvoted = currentVote === 1
              const isDownvoted = currentVote === -1

              return (
                <div
                  key={caption.id}
                  className="relative cursor-pointer group w-full h-full flex"
                  onClick={() => handleImageClick(index)}
                >
                  <div
                    data-tour={index === 0 ? 'feed-card' : undefined}
                    className="relative bg-card text-card-foreground rounded-2xl overflow-hidden
                             shadow-sm ring-1 ring-border/70 hover:shadow-xl hover:-translate-y-0.5
                             transition-all duration-300 flex flex-col w-full
                             sm:max-w-[320px] sm:mx-auto"
                  >
                    {/* Top Section - Branding */}
                    <div className="p-3 flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <BrandImage variant="mark" alt="Crackd" className="w-6 h-6" />
                        <span className="text-primary text-sm font-bold">Crackd</span>
                      </div>

                      {/* Upvote/Downvote counter */}
                      <TooltipProvider>
                        <div
                          data-tour={index === 0 ? 'vote' : undefined}
                          className="flex flex-col items-center gap-0"
                        >
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  handleVote(caption.id, 1)
                                }}
                                className={`cursor-pointer transition-colors ${isUpvoted
                                    ? 'text-primary'
                                    : 'text-muted-foreground hover:text-primary'
                                  }`}
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>

                            <TooltipContent
                              side="left"
                              className="bg-popover text-popover-foreground border border-border"
                            >
                              <p>Upvote</p>
                            </TooltipContent>
                          </Tooltip>

                          <span className="text-foreground text-sm font-semibold tabular-nums">
                            {caption.like_count}
                          </span>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  handleVote(caption.id, -1)
                                }}
                                className={`cursor-pointer transition-colors ${isDownvoted
                                    ? 'text-primary'
                                    : 'text-muted-foreground hover:text-primary'
                                  }`}
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                            </TooltipTrigger>

                            <TooltipContent
                              side="left"
                              className="bg-popover text-popover-foreground border border-border"
                            >
                              <p>Downvote</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </TooltipProvider>
                    </div>

                    {/* Caption text */}
                    <div className="px-3 pb-3">
                      <p
                        className="text-foreground text-[0.98rem] leading-7 font-medium
                        tracking-[0.005em]"
                      >
                        {caption.content}
                      </p>
                      {isAuthenticated && currentUserId === caption.profile_id && (
                        <select
                          aria-label="Caption category"
                          value={caption.category ?? ''}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => handleCategoryChange(caption.id, event.target.value)}
                          className="mt-3 w-full rounded-lg border border-input bg-background
                          px-2 py-1.5
                          text-xs text-foreground focus-visible:outline-none focus-visible:ring-2
                          focus-visible:ring-ring"
                        >
                          <option value="">Uncategorized</option>
                          {categories.map((value) => (
                            <option key={value} value={value}>
                              {value}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Main image */}
                    <div className="w-full flex-1 min-h-[320px] px-3 pb-3">
                      <Top100CaptionImage src={displayUrl} srcSet={srcSet} captionId={caption.id} />
                    </div>

                    {/* Bottom action bar */}
                    <div className="p-3 bg-muted/40 border-t border-border">
                      <div className="flex items-center justify-between">
                        <div
                          data-tour={index === 0 ? 'save' : undefined}
                          className="p-2 text-foreground hover:bg-accent rounded-lg
                                   transition-colors flex
                                   items-center justify-center"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <BookmarkButton
                            bookmarked={savedCaptions.includes(caption.id)}
                            onClick={() => handleSlideSave(caption.id)}
                            size={20}
                          />
                        </div>

                        <div
                          className="p-2 hover:bg-accent rounded-lg
                                   transition-colors flex items-center justify-center"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <ShareModal shareUrl={shareUrl} buttonClassName="text-foreground" />
                        </div>
                      </div>
                      <PostDiscoveryActions captionId={caption.id} imageUrl={caption.image_url}
                        content={caption.content} compact className="mt-2 justify-between" />
                      {!isAuthenticated && (
                        <Link
                          href="/sign-up"
                          onClick={(event) => event.stopPropagation()}
                          className="mt-2 flex items-center justify-center gap-1.5 rounded-lg
                          bg-primary/10 px-2 py-1.5 text-xs font-medium text-primary
                          transition-colors hover:bg-primary/15"
                        >
                          <LockKeyhole className="h-3 w-3" />
                          Sign in to vote and save
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Load more */}
        {isLoading && (
          <p className="text-center text-sm text-muted-foreground" role="status">
            Updating captions…
          </p>
        )}
        {hasMore && (
          <div className="flex justify-center mt-8">
            <button
              type="button"
              onClick={loadMore}
              className="px-6 py-2 bg-primary/20 hover:bg-primary/30 text-primary
                       rounded-full transition-colors duration-200"
            >
              Load More
            </button>
          </div>
        )}

        {/* Caption modal */}
        {selectedIndex !== null && popularCaptions.length > 0 && (
          <CaptionModal
            items={popularCaptions.map((caption) => ({
              id: caption.id,
              content: caption.content,
              imageUrl: caption.image_url,
            }))}
            currentIndex={selectedIndex}
            onClose={handleCloseCarousel}
            onIndexChange={(index) => setSelectedIndex(index)}
            savedCaptionIds={savedCaptions}
            onSave={handleSlideSave}
            wrapNavigation
          />
        )}

        {/* Login prompt modal */}
        <LoginPromptModal
          open={showLoginPrompt}
          onOpenChange={setShowLoginPrompt}
          action={loginPromptAction}
          onProceed={() => {
            setShowLoginPrompt(false)
            router.push('/login')
          }}
        />
      </div>
    </>
  )
}
