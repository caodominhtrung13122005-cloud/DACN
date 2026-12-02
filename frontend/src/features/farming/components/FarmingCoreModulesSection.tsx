import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { User } from '../../../types/auth'
import { OrchardGpsIllustration } from './CropCatalogIcon'

export interface FarmingCoreModulesSectionProps {
  user: User | null
  isAuthenticated: boolean
}

/**
 * Section 3B: Cổng Nông dân Horizontal Banner (Right column of 2-column row, matching Reference Image)
 * - Rich deep emerald forest background (#0C633E -> #198754) with white typography
 * - Left: 3D Orchard & Orange GPS Location Pin illustration
 * - Right: "Cổng Nông dân", "Quản lý mùa vụ và ghi chép canh tác.", and white pill button "Vào Cổng Nông dân ->"
 */
export function FarmingCoreModulesSection({
  user,
  isAuthenticated,
}: FarmingCoreModulesSectionProps) {
  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const farmerPortalPath = isFarmer
    ? '/farmer/production-areas'
    : `/login?redirect=${encodeURIComponent('/farmer/production-areas')}`

  return (
    <section
      id="farming-tools"
      aria-labelledby="farmer-portal-banner-heading"
      className="h-full min-h-[156px] sm:min-h-[168px] relative overflow-hidden rounded-2xl border border-[#0B5D3B] bg-gradient-to-r from-[#0C5E3B] via-[#127448] to-[#1A8A56] px-5 py-5 sm:px-6 sm:py-6 shadow-2xs flex items-center gap-4 sm:gap-6 text-white"
    >
      {/* Left: 3D GPS Orchard Illustration (Preserved) */}
      <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
        <OrchardGpsIllustration className="w-full h-full drop-shadow-sm" />
      </div>

      {/* Right: Title, Clear Subtitle, and 44px White Pill CTA */}
      <div className="relative z-10 space-y-3 min-w-0">
        <div className="space-y-1">
          <h2
            id="farmer-portal-banner-heading"
            className="font-heading font-extrabold text-lg sm:text-xl text-white tracking-tight"
          >
            Cổng Nông dân
          </h2>
          <p className="text-sm sm:text-[15px] text-emerald-50/95 leading-snug font-medium">
            Quản lý vùng trồng và mùa vụ.
          </p>
        </div>

        <div>
          <Link
            id="open-farmer-portal-btn"
            to={farmerPortalPath}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-[#063D2C] bg-white hover:bg-[#EAF8EF] shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0C5E3B]"
          >
            <span>Vào Cổng Nông dân</span>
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
