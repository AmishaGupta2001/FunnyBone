'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ABOUT_DISMISSED_EVENT,
  finishOnboarding,
  TOUR_DISABLED_KEY,
} from '@/components/onboarding-lifecycle'

type Step = { selector: string; title: string; body: string }

const steps: Step[] = [
  {
    selector: '[data-tour="feed-card"]',
    title: 'The meme feed',
    body: 'Scroll the feed for funny captions. Tap a post to take a closer look.',
  },
  {
    selector: '[data-tour="sort"]',
    title: 'Pick your pace',
    body: 'Trending brings the crowd favorites up front. Latest shows fresh posts first.',
  },
  {
    selector: '[data-tour="search"]',
    title: 'Find your kind of funny',
    body: 'Search captions, then narrow the feed by time period or image and GIF.',
  },
  {
    selector: '[data-tour="vote"]',
    title: 'Give it a rating',
    body: 'Upvote the captions that land and downvote the ones that miss.',
  },
  {
    selector: '[data-tour="save"]',
    title: 'Keep the good ones',
    body: 'Bookmark a post to find it later in Saved. Your votes are collected in Liked.',
  },
  {
    selector: '[data-tour="create"]',
    title: 'Make a meme',
    body: 'Ready to make one? Create a meme to upload an image or GIF and write captions.',
  },
]

export function WebsiteTour() {
  const [stepIndex, setStepIndex] = useState<number | null>(null)
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null)

  useEffect(() => {
    const start = () => {
      let disabled = false
      try { disabled = window.localStorage.getItem(TOUR_DISABLED_KEY) === 'true' } catch {}
      if (!disabled) window.setTimeout(() => setStepIndex(0), 900)
    }
    window.addEventListener(ABOUT_DISMISSED_EVENT, start)
    return () => window.removeEventListener(ABOUT_DISMISSED_EVENT, start)
  }, [])

  const step = stepIndex === null ? null : steps[stepIndex]

  const updateTarget = useCallback(() => {
    if (!step) return
    const target = document.querySelector<HTMLElement>(step.selector)
    if (!target) {
      setTargetRect(null)
      return
    }
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    setTargetRect(target.getBoundingClientRect())
  }, [step])

  useEffect(() => {
    if (!step) return
    const target = document.querySelector<HTMLElement>(step.selector)
    if (!target) return
    const previousPosition = target.style.position
    const previousZIndex = target.style.zIndex
    target.style.position = 'relative'
    target.style.zIndex = '101'
    const frame = window.requestAnimationFrame(updateTarget)
    window.addEventListener('resize', updateTarget)
    window.addEventListener('scroll', updateTarget, true)
    return () => {
      target.style.position = previousPosition
      target.style.zIndex = previousZIndex
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', updateTarget)
      window.removeEventListener('scroll', updateTarget, true)
    }
  }, [step, updateTarget])

  const finish = useCallback(() => {
    setStepIndex(null)
    finishOnboarding()
  }, [])

  const disableFutureTours = useCallback(() => {
    try { window.localStorage.setItem(TOUR_DISABLED_KEY, 'true') } catch {}
    finish()
  }, [finish])

  const next = useCallback(() => {
    if (stepIndex === null) return
    if (stepIndex >= steps.length - 1) finish()
    else setStepIndex(stepIndex + 1)
  }, [finish, stepIndex])

  useEffect(() => {
    if (!step) return
    const target = document.querySelector<HTMLElement>(step.selector)
    if (!target) return
    const handleClick = (event: MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      next()
    }
    target.addEventListener('click', handleClick, true)
    return () => target.removeEventListener('click', handleClick, true)
  }, [step, next])

  if (typeof document === 'undefined' || !step || !targetRect) return null

  const cardTop =
    targetRect.bottom + 14 + 190 < window.innerHeight
      ? targetRect.bottom + 14
      : Math.max(16, targetRect.top - 190)
  const cardLeft = Math.min(Math.max(16, targetRect.left), window.innerWidth - 336)

  return createPortal(
    <div
      className="fixed inset-0 z-[100]"
      aria-modal="true"
      role="dialog"
      aria-label="FunnyBone tour"
    >
      <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[3px]" />
      <div
        className="pointer-events-none fixed z-[101] rounded-xl ring-4 ring-primary
          shadow-[0_0_0_9999px_rgba(15,23,42,0.58),0_0_36px_rgba(250,204,21,0.55)]
          transition-all duration-300"
        style={{
          left: targetRect.left - 5,
          top: targetRect.top - 5,
          width: targetRect.width + 10,
          height: targetRect.height + 10,
        }}
      />
      <section
        className="absolute z-[102] w-[min(320px,calc(100vw-32px))] rounded-2xl
          border border-border bg-card/95 p-5 text-card-foreground shadow-2xl backdrop-blur-xl"
        style={{ top: cardTop, left: cardLeft }}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            {stepIndex! + 1} of {steps.length}
          </span>
          <div className="flex flex-col items-end gap-1">
            <button onClick={finish} className="text-xs font-semibold text-foreground underline underline-offset-2">
              Skip
            </button>
            <button onClick={disableFutureTours} className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground">
              Don&apos;t show me again
            </button>
          </div>
        </div>
        <h2 className="text-lg font-bold">{step.title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex gap-1" aria-label={`Step ${stepIndex! + 1} of ${steps.length}`}>
            {steps.map((_, index) => (
              <span
                key={index}
                className={`h-1.5 w-5 rounded-full ${
                  index <= stepIndex! ? 'bg-primary' : 'bg-muted'
                }`}
              />
            ))}
          </div>
          <button
            onClick={next}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground
              transition hover:scale-105"
          >
            {stepIndex === steps.length - 1 ? 'Let’s go!' : 'Next'}
          </button>
        </div>
      </section>
    </div>,
    document.body
  )
}
