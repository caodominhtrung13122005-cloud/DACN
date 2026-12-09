import mekongLandscapeImg from '../../../assets/marketplace-hero-orchard.webp'

export type FarmingToolKey = 'design' | 'season' | 'condition'

/**
 * Clean Hub Hero Banner synchronized with /farming-solutions (#ECF8F0 + Mekong landscape).
 * Simplified Farmer-First headline: "Hôm nay bạn muốn làm gì?"
 */
export function FarmingToolsBanner() {
  return (
    <section
      aria-labelledby="farming-tools-page-title"
      className="relative overflow-hidden rounded-2xl border border-[#CFE7D7] bg-[#ECF8F0] min-h-[150px] sm:min-h-[168px] flex items-center shadow-[0_2px_10px_rgba(6,61,44,0.04)]"
    >
      <div
        className="pointer-events-none select-none absolute inset-y-0 right-0 w-full sm:w-[58%] md:w-[54%] overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={mekongLandscapeImg}
          alt=""
          className="h-full w-full object-cover object-[58%_54%] opacity-25 sm:opacity-95 saturate-[1.06] contrast-[1.03]"
          loading="eager"
        />
        <div
          className="hidden sm:block absolute inset-y-0 left-0 w-40 md:w-52 lg:w-60"
          style={{
            background:
              'linear-gradient(90deg, #ECF8F0 0%, rgba(236,248,240,0.92) 32%, rgba(236,248,240,0.45) 68%, rgba(236,248,240,0) 100%)',
          }}
        />
        <div className="sm:hidden absolute inset-0 bg-gradient-to-r from-[#ECF8F0] via-[#ECF8F0]/92 to-[#ECF8F0]/60" />
      </div>

      <div className="relative z-10 px-5 py-6 sm:px-8 sm:py-7 lg:px-10 max-w-[600px] space-y-2">
        <h1
          id="farming-tools-page-title"
          className="font-heading font-extrabold text-[28px] sm:text-[32px] lg:text-[36px] text-[#063D2C] tracking-[-0.02em] leading-tight"
        >
          Hôm nay bạn muốn làm gì?
        </h1>
        <p className="text-base sm:text-lg text-stone-700 leading-relaxed font-medium">
          Công cụ hỗ trợ nhà vườn Nam Bộ.
        </p>
      </div>
    </section>
  )
}

export default FarmingToolsBanner
