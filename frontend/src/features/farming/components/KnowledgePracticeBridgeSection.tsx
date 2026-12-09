import { ArrowRight, Handshake, MapPin, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { MergedCropCatalogEntry } from '../../../data/farming/cropCatalog'

export interface KnowledgePracticeBridgeSectionProps {
  selectedCrop: MergedCropCatalogEntry | null
}

/**
 * Business-oriented transition band on /farming-solutions ("Từ kiến thức đến thực hành")
 * - White cards + linear icons ONLY (zero extra images, visually distinct from Công cụ nông vụ)
 * - Unified Design System with Công cụ nông vụ (rounded-2xl, #DCEAE1 border, min-h-[44px] secondary CTAs)
 * - Carries real selected crop context to Công cụ nông vụ, Bản đồ nông nghiệp, and Hỗ trợ đầu ra without fake IDs
 */
export function KnowledgePracticeBridgeSection({
  selectedCrop,
}: KnowledgePracticeBridgeSectionProps) {
  const hasSelected = Boolean(selectedCrop)
  const hasRealCropId = Boolean(selectedCrop?.isPublished && selectedCrop.publishedCropId)

  const toolsUrl = selectedCrop
    ? `/farming-tools?tool=condition&crop=${encodeURIComponent(selectedCrop.slug)}`
    : '/farming-tools'

  const mapUrl = (() => {
    if (!selectedCrop) return '/map'
    if (hasRealCropId && selectedCrop.publishedCropId) {
      return `/map?crop_id=${encodeURIComponent(selectedCrop.publishedCropId)}`
    }
    return `/map?crop_name=${encodeURIComponent(selectedCrop.name)}`
  })()

  const outputUrl = (() => {
    if (hasRealCropId && selectedCrop?.publishedCropId) {
      const params = new URLSearchParams({
        crop_id: selectedCrop.publishedCropId,
        category: selectedCrop.categoryKey,
      })
      return `/output-support?${params.toString()}`
    }
    return '/output-support'
  })()

  const cards = [
    {
      id: 'bridge-card-tools',
      icon: Sprout,
      title: 'Công cụ nông vụ',
      description: 'Kiểm tra đất, nước, tính lượng giống và lập lịch mùa vụ.',
      ctaLabel: 'Mở công cụ',
      to: toolsUrl,
    },
    {
      id: 'bridge-card-map',
      icon: MapPin,
      title: 'Bản đồ nông nghiệp',
      description: 'Khám phá các vùng trồng và nguồn cung nông sản tại Nam Bộ.',
      ctaLabel: 'Xem bản đồ',
      to: mapUrl,
    },
    {
      id: 'bridge-card-output',
      icon: Handshake,
      title: 'Hỗ trợ đầu ra',
      description: 'Tìm nhu cầu thu mua và chuẩn bị đầu ra cho mùa vụ.',
      ctaLabel: 'Xem nhu cầu',
      to: outputUrl,
    },
  ]

  return (
    <section
      id="knowledge-practice-bridge"
      aria-labelledby="practice-bridge-heading"
      className="border-t border-[#DCEAE1] pt-7 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="practice-bridge-heading"
              className="font-heading font-extrabold text-xl sm:text-2xl text-[#063D2C] tracking-tight"
            >
              Từ kiến thức đến thực hành
            </h2>
            {hasSelected && selectedCrop && (
              <span
                id="practice-bridge-crop-badge"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EAF8EF] text-[#087F5B] border border-[#CFE7D7]"
              >
                Đang chọn: {selectedCrop.name}
              </span>
            )}
          </div>
          <p className="text-sm text-stone-600 leading-relaxed">
            Áp dụng kiến thức vào khu vườn của bạn.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.id}
              id={card.id}
              className="h-full rounded-2xl border border-[#DCEAE1] bg-white p-5 sm:p-6 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:border-[#087F5B]/45 transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#EAF8EF] text-[#087F5B] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-heading font-bold text-base sm:text-[17px] text-[#063D2C] leading-snug">
                    {card.title}
                  </h3>
                </div>
                <p className="text-sm text-stone-600 leading-relaxed">
                  {card.description}
                </p>
              </div>

              <Link
                to={card.to}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#063D2C] bg-[#F4FAF6] hover:bg-[#E6F6EC] border border-[#CFE7D7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
              >
                <span className="truncate">{card.ctaLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#087F5B]" aria-hidden="true" />
              </Link>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default KnowledgePracticeBridgeSection
