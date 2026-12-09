import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { resolveFarmingPortalCard } from '../../../data/farming/cropCatalog'
import type { User } from '../../../types/auth'
import { OrchardGpsIllustration } from './CropCatalogIcon'

export interface FarmingCoreModulesSectionProps {
  user: User | null
  isAuthenticated: boolean
}

/**
 * Role-aware Cổng Nông dân / Cổng Thu mua card on /farming-solutions
 * - Preserves 3D Orchard & Orange GPS Location Pin illustration
 * - Supports Guest, FARMER, and BUYER destinations cleanly
 */
export function FarmingCoreModulesSection({
  user,
  isAuthenticated,
}: FarmingCoreModulesSectionProps) {
  const portal = resolveFarmingPortalCard(isAuthenticated, user?.role)

  return (
    <section
      id="farming-tools"
      aria-labelledby="farmer-portal-banner-heading"
      className="h-full min-h-[168px] relative overflow-hidden rounded-2xl border border-[#0B5D3B] bg-gradient-to-r from-[#0C5E3B] via-[#127448] to-[#1A8A56] p-5 sm:p-6 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-4 sm:gap-6 text-white"
    >
      {/* Left: 3D GPS Orchard Illustration (Preserved) */}
      <div className="w-20 h-20 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
        <OrchardGpsIllustration className="w-full h-full drop-shadow-sm" />
      </div>

      {/* Right: Role-aware Title, Subtitle, and single-line 44px White Pill CTA */}
      <div className="relative z-10 flex-1 flex flex-col justify-between gap-3.5 min-w-0">
        <div className="space-y-1.5">
          <h2
            id="farmer-portal-banner-heading"
            className="font-heading font-extrabold text-lg sm:text-xl text-white tracking-tight"
          >
            {portal.title}
          </h2>
          <p className="text-sm text-emerald-50/95 leading-relaxed">
            {portal.description}
          </p>
        </div>

        <div>
          <Link
            id="open-farmer-portal-btn"
            to={portal.targetPath}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-[#063D2C] bg-white hover:bg-[#EAF8EF] shadow-xs whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0C5E3B]"
          >
            <span>{portal.ctaLabel}</span>
            <ArrowRight
              className="w-4 h-4 text-[#087F5B] shrink-0"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  )
}

export default FarmingCoreModulesSection
