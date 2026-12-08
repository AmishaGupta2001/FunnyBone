'use client'

import { useEffect, useState } from 'react'
import { MessageCircle, Sparkles, Trash2, ArrowLeft, LoaderCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LoginPromptModal } from '@/components/ui/login-prompt-modal'
import { CaptionViewV2 } from '@/components/ui/caption-view-v2'
import { checkAuthStatusAction } from '@/app/actions/auth/check-auth-status'
import {
  addCaptionCommentAction,
  deleteCaptionCommentAction,
  fetchCaptionCommentsAction,
  fetchMoreLikeThisAction,
} from '@/app/actions/captions/post-discovery-actions'
import { buildCaptionShareUrl } from '@/utils/site-url'

type CommentRow = Awaited<ReturnType<typeof fetchCaptionCommentsAction>>[number]
type RelatedResult = Awaited<ReturnType<typeof fetchMoreLikeThisAction>>
type RelatedPost = RelatedResult['posts'][number]

function displayName(firstName: string | null, lastName: string | null, profileId: string) {
  const name = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ')
  return name || `Name not available · ${profileId.slice(0, 8)}`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value)
  )
}

function mergeComments<T extends { id: string; created_datetime_utc: string }>(
  existing: T[],
  incoming: T[]
) {
  const unique = new Map(existing.map((comment) => [comment.id, comment]))
  for (const comment of incoming) unique.set(comment.id, comment)
  return [...unique.values()].sort((a, b) => {
    const timeOrder = a.created_datetime_utc.localeCompare(b.created_datetime_utc)
    return timeOrder || a.id.localeCompare(b.id)
  })
}

function mergeRelatedPosts<T extends { id: string }>(existing: T[], incoming: T[]) {
  const unique = new Map(existing.map((post) => [post.id, post]))
  for (const post of incoming) unique.set(post.id, post)
  return [...unique.values()]
}

export function PostDiscoveryActions({
  captionId,
  imageUrl,
  content,
  className = '',
  compact = false,
  autoOpenComments = false,
}: {
  captionId: string
  imageUrl: string
  content: string
  className?: string
  compact?: boolean
  autoOpenComments?: boolean
}) {
  const router = useRouter()
  const [dialog, setDialog] = useState<'comments' | 'related' | null>(
    autoOpenComments ? 'comments' : null
  )
  const [comments, setComments] = useState<CommentRow[]>([])
  const [commentOffset, setCommentOffset] = useState(0)
  const [hasMoreComments, setHasMoreComments] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [isLoadingComments, setIsLoadingComments] = useState(false)
  const [isPosting, setIsPosting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [commentError, setCommentError] = useState('')
  const [showLoginPrompt, setShowLoginPrompt] = useState(false)
  const [related, setRelated] = useState<RelatedResult | null>(null)
  const [relatedError, setRelatedError] = useState('')
  const [isLoadingRelated, setIsLoadingRelated] = useState(false)
  const [isLoadingMoreRelated, setIsLoadingMoreRelated] = useState(false)
  const [selectedRelatedPost, setSelectedRelatedPost] = useState<RelatedPost | null>(null)

  useEffect(() => {
    if (dialog !== 'comments' || authChecked) return
    checkAuthStatusAction()
      .then(({ isAuthenticated: authenticated, isAnonymous, userId }) => {
        setIsAuthenticated(authenticated && !isAnonymous)
        setCurrentUserId(userId)
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true))
  }, [dialog, authChecked])

  useEffect(() => {
    if (autoOpenComments) setDialog('comments')
  }, [autoOpenComments])

  useEffect(() => {
    if (dialog !== 'comments') return
    let active = true
    setIsLoadingComments(true)
    setCommentError('')
    fetchCaptionCommentsAction(captionId, 0)
      .then((rows) => {
        if (!active) return
        setComments(rows)
        setCommentOffset(rows.length)
        setHasMoreComments(rows.length === 50)
      })
      .catch((error: unknown) => {
        if (active)
          setCommentError(error instanceof Error ? error.message : 'Could not load comments.')
      })
      .finally(() => {
        if (active) setIsLoadingComments(false)
      })
    return () => {
      active = false
    }
  }, [captionId, dialog])

  useEffect(() => {
    if (dialog !== 'related' || related) return
    let active = true
    setIsLoadingRelated(true)
    setRelatedError('')
    fetchMoreLikeThisAction(captionId)
      .then((result) => {
        if (active) setRelated(result)
      })
      .catch((error: unknown) => {
        if (active)
          setRelatedError(error instanceof Error ? error.message : 'Could not load related posts.')
      })
      .finally(() => {
        if (active) setIsLoadingRelated(false)
      })
    return () => {
      active = false
    }
  }, [captionId, dialog, related])

  const promptLogin = () => setShowLoginPrompt(true)

  const loadMoreComments = async () => {
    setIsLoadingComments(true)
    setCommentError('')
    try {
      const rows = await fetchCaptionCommentsAction(captionId, commentOffset)
      setComments((previous) => mergeComments(previous, rows))
      setCommentOffset((previous) => previous + rows.length)
      setHasMoreComments(rows.length === 50)
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not load more comments.')
    } finally {
      setIsLoadingComments(false)
    }
  }

  const loadMoreRelated = async () => {
    if (!related?.nextOffset || isLoadingMoreRelated) return
    setIsLoadingMoreRelated(true)
    setRelatedError('')
    try {
      const nextPage = await fetchMoreLikeThisAction(captionId, related.nextOffset)
      setRelated((current) => current ? {
        ...nextPage,
        posts: mergeRelatedPosts(current.posts, nextPage.posts),
      } : nextPage)
    } catch (error) {
      setRelatedError(error instanceof Error ? error.message : 'Could not load more related posts.')
    } finally {
      setIsLoadingMoreRelated(false)
    }
  }

  const submitComment = async () => {
    if (!commentText.trim() || isPosting) return
    if (!isAuthenticated) {
      promptLogin()
      return
    }
    setIsPosting(true)
    setCommentError('')
    try {
      const addedComment = await addCaptionCommentAction(captionId, commentText)
      setCommentText('')
      setComments((previous) => mergeComments(previous, [addedComment]))
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not post your comment.')
    } finally {
      setIsPosting(false)
    }
  }

  const deleteComment = async (commentId: string) => {
    setDeletingId(commentId)
    setCommentError('')
    try {
      await deleteCaptionCommentAction(commentId)
      setComments((previous) => previous.filter((comment) => comment.id !== commentId))
      setConfirmDeleteId(null)
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Could not delete this comment.')
    } finally {
      setDeletingId(null)
    }
  }

  const buttonClass = compact
    ? 'inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium ' +
      'text-foreground transition-colors hover:bg-accent'
    : 'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ' +
      'text-foreground transition-colors hover:bg-accent'

  return (
    <>
      <div className={`flex flex-wrap items-center gap-1 ${className}`}>
        <button
          type="button"
          className={buttonClass}
          aria-label="Open comments"
          onClick={(event) => {
            event.stopPropagation()
            setDialog('comments')
          }}
        >
          <MessageCircle className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
          <span>Comments</span>
        </button>
        <button
          type="button"
          className={buttonClass}
          aria-label="More Like This"
          onClick={(event) => {
            event.stopPropagation()
            setRelated(null)
            setSelectedRelatedPost(null)
            setDialog('related')
          }}
        >
          <Sparkles className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
          <span>More Like This</span>
        </button>
      </div>

      <Dialog
        open={dialog === 'comments'}
        onOpenChange={(open) => {
          if (!open) setDialog(null)
        }}
      >
        <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0 sm:rounded-2xl">
          <div className="grid max-h-[92dvh] min-h-[min(650px,80dvh)] grid-cols-1
            sm:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
            <div className="hidden min-h-0 items-center justify-center bg-muted/40 p-5 sm:flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt="Post image"
                className="max-h-[82dvh] max-w-full object-contain"
              />
            </div>
            <section className="flex min-h-0 flex-col bg-background text-foreground">
              <DialogHeader className="border-b border-border px-5 py-4 pr-12 text-left">
                <DialogTitle>Comments</DialogTitle>
                <DialogDescription className="line-clamp-2">{content}</DialogDescription>
              </DialogHeader>
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                <div className="mb-4 flex justify-center sm:hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt="Post image"
                    className="max-h-56 max-w-full rounded-lg object-contain"
                  />
                </div>
                {isLoadingComments && comments.length === 0 && (
                  <p className="text-sm text-muted-foreground">Loading comments…</p>
                )}
                {!isLoadingComments && comments.length === 0 && !commentError && (
                  <p className="text-sm text-muted-foreground">
                    No comments yet. Start the conversation.
                  </p>
                )}
                {comments.map((comment) => (
                  <article key={comment.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {displayName(comment.first_name, comment.last_name, comment.profile_id)}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                        {comment.content}
                      </p>
                      <time
                        dateTime={comment.created_datetime_utc}
                        className="mt-1 block text-xs text-muted-foreground"
                      >
                        {formatDate(comment.created_datetime_utc)}
                      </time>
                      {confirmDeleteId === comment.id && (
                        <div className="mt-2 flex items-center gap-2 text-xs">
                          <span>Delete this comment?</span>
                          <button
                            type="button"
                            onClick={() => deleteComment(comment.id)}
                            disabled={deletingId === comment.id}
                            className="font-semibold text-destructive disabled:opacity-50"
                          >
                            {deletingId === comment.id ? 'Deleting…' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-muted-foreground"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                    {comment.profile_id === currentUserId && (
                      <button
                        type="button"
                        aria-label="Delete your comment"
                        title="Delete comment"
                        onClick={() => setConfirmDeleteId(comment.id)}
                        disabled={deletingId === comment.id}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-accent
                          hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </article>
                ))}
                {hasMoreComments && (
                  <button
                    type="button"
                    onClick={loadMoreComments}
                    disabled={isLoadingComments}
                    className="text-sm font-medium text-primary disabled:opacity-50"
                  >
                    {isLoadingComments ? 'Loading…' : 'Load older comments'}
                  </button>
                )}
                {commentError && (
                  <p role="alert" className="text-sm text-destructive">
                    {commentError}
                  </p>
                )}
              </div>
              <div className="border-t border-border p-4">
                <label htmlFor={`comment-${captionId}`} className="sr-only">
                  Write a comment
                </label>
                <textarea
                  id={`comment-${captionId}`}
                  value={commentText}
                  maxLength={2000}
                  onChange={(event) => setCommentText(event.target.value)}
                  onFocus={() => {
                    if (authChecked && !isAuthenticated) promptLogin()
                  }}
                  onClick={() => {
                    if (authChecked && !isAuthenticated) promptLogin()
                  }}
                  placeholder={isAuthenticated ? 'Write a comment…' : 'Sign in to write a comment'}
                  readOnly={!isAuthenticated}
                  rows={2}
                  className="w-full resize-none rounded-lg border border-input
                    bg-background px-3 py-2
                    text-sm outline-none placeholder:text-muted-foreground
                    focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">{commentText.length}/2000</span>
                  <button
                    type="button"
                    onClick={submitComment}
                    disabled={!commentText.trim() || isPosting}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold
                      text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed
                      disabled:opacity-50"
                  >
                    {isPosting ? 'Posting…' : 'Post'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === 'related'}
        onOpenChange={(open) => {
          if (!open) {
            setDialog(null)
            setSelectedRelatedPost(null)
          }
        }}
      >
        <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto">
          <DialogHeader className="text-left">
            {selectedRelatedPost ? (
              <button
                type="button"
                onClick={() => setSelectedRelatedPost(null)}
                className="mb-2 inline-flex w-fit items-center gap-2 text-sm text-primary"
              >
                <ArrowLeft className="h-4 w-4" /> Back to related posts
              </button>
            ) : null}
            <DialogTitle>More Like This</DialogTitle>
            <DialogDescription>
              {selectedRelatedPost
                ? 'Viewing a related post.'
                : 'Posts in the same category as the selected post.'}
            </DialogDescription>
          </DialogHeader>
          {selectedRelatedPost ? (
            <CaptionViewV2
              id={selectedRelatedPost.id}
              imageUrl={selectedRelatedPost.imageUrl}
              content={selectedRelatedPost.content}
              saved={false}
              onSave={() => undefined}
              shareUrl={buildCaptionShareUrl(selectedRelatedPost.id)}
              isPublic
              isOwner={false}
              imageClassName="max-h-[52vh] w-auto max-w-full object-contain"
              containerClassName="my-0 flex w-full items-center justify-center"
            />
          ) : (
            <>
              <div className="mb-5 flex items-center gap-3 rounded-xl border border-border
                bg-muted/40 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="Selected post"
                  className="h-16 w-16 rounded-lg object-cover"
                />
                <p className="line-clamp-3 text-sm text-muted-foreground">{content}</p>
              </div>
              {isLoadingRelated && (
                <div
                  role="status"
                  className="flex items-center justify-center gap-2 py-12 text-muted-foreground"
                >
                  <LoaderCircle className="h-5 w-5 animate-spin" /> Finding related posts…
                </div>
              )}
              {relatedError && (
                <p role="alert" className="py-8 text-center text-sm text-destructive">
                  {relatedError}
                </p>
              )}
              {!isLoadingRelated && !relatedError && related?.category === null && (
                <p className="py-8 text-center text-muted-foreground">
                  This post has no category yet, so recommendations are unavailable.
                </p>
              )}
              {!isLoadingRelated &&
                !relatedError &&
                related?.category &&
                related.posts.length === 0 && (
                  <p className="py-8 text-center text-muted-foreground">
                    There are no other public posts in “{related.category}” yet.
                  </p>
                )}
              {!isLoadingRelated && !relatedError && related && related.posts.length > 0 && (
                <>
                  <p className="mb-3 text-sm font-medium text-muted-foreground">
                    {related.category}
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {related.posts.map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setSelectedRelatedPost(post)}
                        className="group overflow-hidden rounded-xl border border-border bg-card
                          text-left hover:ring-2 hover:ring-primary/50"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={post.imageUrl}
                          alt="Related meme"
                          className="aspect-square w-full bg-muted object-contain"
                        />
                        <span className="line-clamp-3 block p-3 text-sm text-card-foreground">
                          {post.content}
                        </span>
                      </button>
                    ))}
                  </div>
                  {related.nextOffset !== null && (
                    <div className="mt-5 flex justify-center">
                      <button type="button" onClick={loadMoreRelated}
                        disabled={isLoadingMoreRelated}
                        className="rounded-full bg-primary/10 px-5 py-2 text-sm font-medium
                          text-primary hover:bg-primary/15 disabled:opacity-50">
                        {isLoadingMoreRelated ? 'Loading…' : 'Load more'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <LoginPromptModal
        open={showLoginPrompt}
        onOpenChange={setShowLoginPrompt}
        action="comment"
        onProceed={() => {
          setShowLoginPrompt(false)
          router.push(
            `/login?redirect_to=${encodeURIComponent(`/caption/${captionId}?comments=1`)}`
          )
        }}
      />
    </>
  )
}
