import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import Lenis from 'lenis'
import AOS from 'aos'

declare global {
  interface Window {
    __mekagreenLenis?: Lenis | null
    __mekagreenLenisProfile?: 'L1' | 'L2' | 'L3'
  }
}

export type LenisSmoothingProfile = 'L1' | 'L2' | 'L3'

export const LENIS_PROFILES: Record<
  LenisSmoothingProfile,
  { lerp: number; wheelMultiplier: number; label: string }
> = {
  // L1: Snappy wheel response, minimal inertia tail
  L1: { lerp: 0.12, wheelMultiplier: 1.0, label: 'Snappy (lerp 0.12)' },
  // L2: Balanced editorial smoothness (Selected default — responsive wheel + smooth glide)
  L2: { lerp: 0.095, wheelMultiplier: 1.0, label: 'Balanced Editorial (lerp 0.095)' },
  // L3: Deep inertia float
  L3: { lerp: 0.065, wheelMultiplier: 0.92, label: 'Deep Float (lerp 0.065)' },
}

let activeLenis: Lenis | null = null
let aosInitialized = false

export function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function getActiveLenis(): Lenis | null {
  return activeLenis
}

export function refreshAOS(): void {
  if (typeof window === 'undefined') return
  if (!isReducedMotionPreferred()) {
    AOS.refresh()
  }
}

export function smoothScrollTo(
  target: string | HTMLElement | number,
  options?: { offset?: number; immediate?: boolean }
): void {
  if (typeof window === 'undefined') return

  const offset = options?.offset ?? 0
  const immediate = options?.immediate ?? isReducedMotionPreferred()

  if (activeLenis && !isReducedMotionPreferred()) {
    activeLenis.scrollTo(target, {
      offset,
      immediate,
    })
    return
  }

  if (typeof target === 'number') {
    window.scrollTo({
      top: target,
      left: 0,
      behavior: immediate ? 'auto' : 'smooth',
    })
    return
  }

  const el =
    typeof target === 'string'
      ? (document.querySelector(target) as HTMLElement | null) ||
        document.getElementById(target.replace(/^#/, ''))
      : target

  if (el) {
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY + offset)
    window.scrollTo({
      top,
      left: 0,
      behavior: immediate ? 'auto' : 'smooth',
    })
  }
}

/**
 * Unified Lenis + AOS lifecycle hook for PublicLayout.
 * - Scopes Lenis strictly to `/` (Homepage) and `/about` (AboutPage); keeps 100% native scroll on
 *   `/marketplace`, `/map`, `/production-areas`, `/trace`, `/for-farmers`, auth, and dashboards.
 * - Guarantees a single Lenis instance and single RAF loop (safe under React 19 Strict Mode).
 * - Honors `prefers-reduced-motion: reduce` dynamically without hiding any content.
 */
export function usePublicSmoothMotion(): void {
  const location = useLocation()
  const navigationType = useNavigationType()
  const prevPathnameRef = useRef<string | null>(null)

  const isLenisEligibleRoute =
    location.pathname === '/' || location.pathname === '/about'

  // 1. Initialize AOS & listen to Reduced Motion changes
  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncMotionState = (reduced: boolean) => {
      document.documentElement.setAttribute(
        'data-reduced-motion',
        reduced ? 'true' : 'false'
      )
      AOS.init({
        duration: 800,
        easing: 'ease-out-cubic',
        once: true,
        offset: 48,
        delay: 0,
        disable: reduced,
      })
      aosInitialized = true
      if (!reduced) {
        AOS.refreshHard()
      }
    }

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    syncMotionState(mediaQuery.matches)

    const handleChange = (event: MediaQueryListEvent) => {
      syncMotionState(event.matches)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [])

  // 2. Manage single Lenis instance + single RAF loop on `/` and `/about`
  useEffect(() => {
    if (typeof window === 'undefined') return

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let lenisInstance: Lenis | null = null
    let rafId = 0

    const destroyLenis = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
      if (lenisInstance) {
        lenisInstance.destroy()
        lenisInstance = null
      }
      if (activeLenis) {
        activeLenis.destroy()
        activeLenis = null
      }
      window.__mekagreenLenis = null
    }

    const startLenisIfAllowed = () => {
      destroyLenis()

      if (!isLenisEligibleRoute || mediaQuery.matches) {
        return
      }

      const profileKey: LenisSmoothingProfile =
        window.__mekagreenLenisProfile || 'L2'
      const profile = LENIS_PROFILES[profileKey] || LENIS_PROFILES.L2

      const instance = new Lenis({
        lerp: profile.lerp,
        wheelMultiplier: profile.wheelMultiplier,
        touchMultiplier: 1,
        smoothWheel: true,
        syncTouch: false,
        autoResize: true,
        allowNestedScroll: true,
        stopInertiaOnNavigate: true,
        respectReducedMotion: true,
        prevent: (node: HTMLElement) => {
          if (!node) return false
          return (
            node.classList?.contains('leaflet-container') ||
            node.closest?.('.leaflet-container') !== null ||
            node.hasAttribute?.('data-lenis-prevent') ||
            node.closest?.('[data-lenis-prevent]') !== null
          )
        },
      })

      lenisInstance = instance
      activeLenis = instance
      window.__mekagreenLenis = instance

      const raf = (time: number) => {
        instance.raf(time)
        rafId = window.requestAnimationFrame(raf)
      }
      rafId = window.requestAnimationFrame(raf)
    }

    startLenisIfAllowed()

    const handleMediaChange = () => {
      startLenisIfAllowed()
    }

    mediaQuery.addEventListener('change', handleMediaChange)

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange)
      destroyLenis()
    }
  }, [isLenisEligibleRoute])

  // 3. Handle route navigation scroll restoration, #hash anchors, and AOS refresh
  useEffect(() => {
    if (typeof window === 'undefined') return

    const isSamePathnameWithoutHash =
      prevPathnameRef.current !== null &&
      prevPathnameRef.current === location.pathname &&
      !location.hash
    prevPathnameRef.current = location.pathname

    // Query-only updates on the same page (e.g. ?crop=oi) should NOT force scroll-to-top
    // or trigger a full-DOM AOS.refreshHard() scan.
    if (isSamePathnameWithoutHash) return

    let hashTimer: ReturnType<typeof setTimeout> | null = null
    let settleTimer: ReturnType<typeof setTimeout> | null = null
    let aosTimer: ReturnType<typeof setTimeout> | null = null
    let userInterrupted = false

    const cancelSettleOnUserInput = () => {
      userInterrupted = true
      if (settleTimer) {
        clearTimeout(settleTimer)
        settleTimer = null
      }
    }

    if (location.hash) {
      const rawId = location.hash.replace(/^#/, '')
      const targetId = rawId === 'hop-tac' ? 'lien-he' : rawId

      window.addEventListener('wheel', cancelSettleOnUserInput, { passive: true, once: true })
      window.addEventListener('touchstart', cancelSettleOnUserInput, { passive: true, once: true })

      const scrollToTargetElement = (el: HTMLElement, immediate = false) => {
        if (activeLenis) {
          activeLenis.resize()
        }
        smoothScrollTo(el, { offset: -88, immediate })
      }

      const attemptScrollToHash = (attemptsLeft: number) => {
        const el = document.getElementById(targetId)
        if (el) {
          scrollToTargetElement(el, false)
          if (aosInitialized && !isReducedMotionPreferred()) {
            AOS.refresh()
          }
          // Re-align once after lazy images/AOS/Lenis dimensions settle
          settleTimer = setTimeout(() => {
            if (userInterrupted) return
            const settledEl = document.getElementById(targetId)
            if (settledEl) {
              scrollToTargetElement(settledEl, false)
            }
          }, 360)
        } else if (attemptsLeft > 0) {
          hashTimer = setTimeout(() => attemptScrollToHash(attemptsLeft - 1), 80)
        }
      }

      hashTimer = setTimeout(() => attemptScrollToHash(12), 60)
    } else if (navigationType !== 'POP') {
      smoothScrollTo(0, { immediate: true })
    }

    aosTimer = setTimeout(() => {
      if (aosInitialized && !isReducedMotionPreferred()) {
        AOS.refreshHard()
      }
    }, 120)

    return () => {
      window.removeEventListener('wheel', cancelSettleOnUserInput)
      window.removeEventListener('touchstart', cancelSettleOnUserInput)
      if (hashTimer) clearTimeout(hashTimer)
      if (settleTimer) clearTimeout(settleTimer)
      if (aosTimer) clearTimeout(aosTimer)
    }
  }, [location.pathname, location.hash, location.key, navigationType])
}

