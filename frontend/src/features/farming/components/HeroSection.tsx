import { MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface HeroSectionProps {
  onExploreClick?: () => void
  onSearchClick?: () => void
}

/**
 * Functional-First Header for MEKAGREEN Farming Hub (Task FE-001)
 * Replaces the large marketing hero banner with a concise, functional page title.
 */
export function HeroSection({ onExploreClick: _onExploreClick, onSearchClick: _onSearchClick }: HeroSectionProps = {}) {
  return (
    <header className="space-y-3 pt-1">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="text-xs text-stone-500 flex items-center gap-1.5">
        <Link
          to="/"
          className="hover:text-[#087F5B] transition-colors focus-visible:outline-none focus-visible:underline"
        >
          Trang chủ
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-stone-900 font-semibold" aria-current="page">
          Giải pháp canh tác
        </span>
      </nav>

      {/* Main Functional Title & Geographic Scope */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-stone-200/80">
        <div className="space-y-1">
          <h1
            id="page-title"
            className="font-heading font-extrabold text-2xl sm:text-3xl text-[#063D2C] tracking-tight"
          >
            Giải pháp canh tác
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-2xl">
            Tra cứu kiến thức cây trồng và quản lý hoạt động canh tác tại Nam Bộ.
          </p>
        </div>

        {/* Geographic Scope Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 self-start sm:self-auto shrink-0">
          <MapPin className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
          <span>Nam Bộ (ĐBSCL & Đông Nam Bộ)</span>
        </div>
      </div>
    </header>
  )
}

export default HeroSection
