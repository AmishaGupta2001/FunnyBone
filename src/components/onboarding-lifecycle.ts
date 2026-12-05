export const ABOUT_DISMISSED_EVENT = 'funnybone:about-dismissed'
export const TOUR_DISABLED_KEY = 'funnybone-tour-disabled-v1'

const VISIT_KEY = 'funnybone-onboarding-visit-v1'

type Lifecycle = {
  started: boolean
  finished: boolean
}

declare global {
  interface Window {
    __funnybone_onboarding?: Lifecycle
  }
}

function getLifecycle(): Lifecycle {
  if (typeof window === 'undefined') return { started: false, finished: false }
  if (!window.__funnybone_onboarding) {
    let started = false
    try {
      started = window.sessionStorage.getItem(VISIT_KEY) === 'started'
      // A reload begins a new visit; redirects and route transitions do not.
      const navigation = performance.getEntriesByType('navigation')[0] as
        | PerformanceNavigationTiming
        | undefined
      if (navigation?.type === 'reload') {
        window.sessionStorage.removeItem(VISIT_KEY)
        started = false
      }
    } catch {}
    window.__funnybone_onboarding = { started, finished: false }
  }
  return window.__funnybone_onboarding
}

export function canStartOnboarding(): boolean {
  if (typeof window === 'undefined') return false
  const lifecycle = getLifecycle()
  if (lifecycle.started || lifecycle.finished) return false
  try {
    if (window.localStorage.getItem(TOUR_DISABLED_KEY) === 'true') return false
  } catch {}
  return true
}

export function suppressOnboardingForVisit(): void {
  if (typeof window === 'undefined') return
  const lifecycle = getLifecycle()
  lifecycle.started = true
  try { window.sessionStorage.setItem(VISIT_KEY, 'started') } catch {}
}

export function startOnboarding(): boolean {
  if (!canStartOnboarding()) return false
  const lifecycle = getLifecycle()
  lifecycle.started = true
  try { window.sessionStorage.setItem(VISIT_KEY, 'started') } catch {}
  return true
}

export function finishOnboarding(): void {
  const lifecycle = getLifecycle()
  lifecycle.finished = true
}
