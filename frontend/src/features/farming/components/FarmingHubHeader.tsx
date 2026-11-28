export interface FarmingHubHeaderProps {
  searchQuery?: string
  onSearchChange?: (query: string) => void
}

/**
 * Section 1: Minimalist Hero Banner matching the Owner's latest reference design
 * - Crisp right landscape artwork (leaves, coconut trees, river)
 * - Clean Title "Giải pháp canh tác Nam Bộ" + Sprout icon + 1-line subtitle
 */
export function FarmingHubHeader(_props: FarmingHubHeaderProps = {}) {
  return (
    <section
      aria-labelledby="page-title"
      className="relative overflow-hidden rounded-2xl border border-[#D4E9DA] bg-[#ECF8F0] shadow-2xs"
    >
      {/* Right-side Southern Vietnam Agricultural Landscape Artwork */}
      <div
        className="pointer-events-none select-none absolute inset-y-0 right-0 w-full sm:w-[56%] md:w-[54%] lg:w-[52%] overflow-hidden"
        aria-hidden="true"
      >
        <img
          src="/images/farming/hero-right-landscape.webp"
          alt=""
          className="h-full w-full object-cover object-right opacity-25 sm:opacity-100 contrast-[1.06] saturate-[1.06]"
          loading="eager"
        />
        {/* Smooth left transition seam only */}
        <div className="hidden sm:block absolute inset-y-0 left-0 w-24 md:w-32 bg-gradient-to-r from-[#ECF8F0] via-[#ECF8F0]/80 to-transparent" />
        <div className="sm:hidden absolute inset-0 bg-gradient-to-r from-[#ECF8F0] via-[#ECF8F0]/85 to-[#ECF8F0]/45" />
      </div>

      {/* Left Introductory Content */}
      <div className="relative z-10 px-5 py-5 sm:px-8 sm:py-7 lg:px-10 lg:py-8 max-w-xl space-y-2">
        <h1
          id="page-title"
          className="font-heading font-extrabold text-2xl sm:text-3xl lg:text-[32px] text-[#063D2C] tracking-tight leading-tight flex items-center flex-wrap gap-2"
        >
          <span>Giải pháp canh tác Nam Bộ</span>
          <svg
            viewBox="0 0 32 32"
            className="w-6 h-6 sm:w-7 sm:h-7 inline-block shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M16 27V14M16 18C16 12 21 8 27 8C27 14 23 18 16 18ZM16 21C16 16 12 12 6 12C6 17 10 21 16 21Z"
              stroke="#13794B"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M16 18C16 12 21 8 27 8C27 14 23 18 16 18Z"
              fill="#40C057"
              fillOpacity="0.35"
            />
            <path
              d="M16 21C16 16 12 12 6 12C6 17 10 21 16 21Z"
              fill="#40C057"
              fillOpacity="0.35"
            />
          </svg>
        </h1>
        <p className="text-xs sm:text-[15px] text-stone-700 leading-relaxed font-medium">
          Kiến thức và công cụ hỗ trợ canh tác hiệu quả cho nhà nông.
        </p>
      </div>
    </section>
  )
}

export default FarmingHubHeader
