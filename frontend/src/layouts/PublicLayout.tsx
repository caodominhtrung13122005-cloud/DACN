import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { PublicHeader } from '../components/navigation/PublicHeader'
import { PublicFooter } from '../components/navigation/PublicFooter'
import { MekaAiFloatingWidget } from '../components/meka-ai/MekaAiFloatingWidget'
import { PageLoadingFallback } from '../components/common/LoadingFallback'
import { usePublicSmoothMotion } from '../utils/smoothScroll'

export function PublicLayout() {
  usePublicSmoothMotion()

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg-page)] text-[var(--color-text-primary)] relative">
      {/* Floating Pill Glass Header with MegaMenu & Mobile Drawer */}
      <PublicHeader />

      {/* Main Page Content */}
      <main className="flex-1 w-full" id="main-content">
        <Suspense fallback={<PageLoadingFallback />}>
          <Outlet />
        </Suspense>
      </main>

      {/* Public Footer — Forest Green Agritech Theme */}
      <PublicFooter />

      {/* Unified Meka AI Floating Chat Widget */}
      <MekaAiFloatingWidget />
    </div>
  )
}

export default PublicLayout
