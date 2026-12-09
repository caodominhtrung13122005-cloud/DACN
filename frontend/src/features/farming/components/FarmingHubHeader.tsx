import mekongLandscapeImg from '../../../assets/marketplace-hero-orchard.webp'

export interface FarmingHubHeaderProps {
  searchQuery?: string
  onSearchChange?: (query: string) => void
}

/**
 * Section 1: Compact Horizontal Hero Banner (160–180px)
 * - Authentic Southern Vietnam Mekong Delta orchard & waterway landscape on right
 * - Soft gradient transition into light mint-cream left surface (#ECF8F0)
 * - Clean title "Giải pháp canh tác Nam Bộ" + 1-line subtitle, zero extra CTA clutter
 */
export function FarmingHubHeader(_props: FarmingHubHeaderProps = {}) {
  return (
    <section
      aria-labelledby="page-title"
      className="relative overflow-hidden rounded-2xl border border-[#CFE7D7] bg-[#ECF8F0] min-h-[160px] sm:min-h-[176px] flex items-center shadow-[0_2px_10px_rgba(6,61,44,0.04)]"
    >
      {/* Right-side Southern Vietnam Mekong Delta Agricultural Landscape */}
      <div
        className="pointer-events-none select-none absolute inset-y-0 right-0 w-full sm:w-[60%] md:w-[56%] lg:w-[54%] overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={mekongLandscapeImg}
          alt=""
          className="h-full w-full object-cover object-[58%_54%] opacity-25 sm:opacity-95 saturate-[1.06] contrast-[1.03]"
          loading="eager"
        />
        {/* Soft horizontal transition between photo and text area */}
        <div
          className="hidden sm:block absolute inset-y-0 left-0 w-40 md:w-52 lg:w-60"
          style={{
            background:
              'linear-gradient(90deg, #ECF8F0 0%, rgba(236,248,240,0.92) 32%, rgba(236,248,240,0.45) 68%, rgba(236,248,240,0) 100%)',
          }}
        />
        <div className="sm:hidden absolute inset-0 bg-gradient-to-r from-[#ECF8F0] via-[#ECF8F0]/90 to-[#ECF8F0]/55" />
      </div>

      {/* Left Introductory Content */}
      <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7 lg:px-10 max-w-[560px] space-y-2">
        <h1
          id="page-title"
          className="font-heading font-extrabold text-2xl sm:text-3xl lg:text-[34px] text-[#063D2C] tracking-[-0.02em] leading-tight"
        >
          Giải pháp canh tác Nam Bộ
        </h1>
        <p className="text-sm sm:text-[15px] text-stone-700 leading-relaxed font-medium">
          Tra cứu kỹ thuật trồng, điều kiện đất nước, giai đoạn sinh trưởng và sâu bệnh Nam Bộ.
        </p>
      </div>
    </section>
  )
}

export default FarmingHubHeader
