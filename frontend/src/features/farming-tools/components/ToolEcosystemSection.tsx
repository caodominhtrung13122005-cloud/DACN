import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { FarmingToolsWorkspaceState } from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'

export interface EcosystemCardDescriptor {
  key: string
  imageSrc: string
  imageAlt: string
  title: string
  description: string
  note?: string
  ctaLabel: string
  to?: string
  onClick?: () => void
}

interface ToolEcosystemSectionProps {
  tool: FarmingToolKey
  workspace: FarmingToolsWorkspaceState
  contextSummary: string
  cards: EcosystemCardDescriptor[]
}

/**
 * Unified Design System lower exploration section ("Tiếp tục với [Tên cây]")
 * matching Hub's exact 3-column grid, compact photo height, typography, and aligned buttons.
 */
export function ToolEcosystemSection({
  tool,
  workspace,
  contextSummary,
  cards,
}: ToolEcosystemSectionProps) {
  return (
    <section
      aria-labelledby={`continue-${tool}-heading`}
      data-aos="fade-up"
      className="border-t border-[#DCEAE1] pt-7 space-y-5"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id={`continue-${tool}-heading`}
            className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C] tracking-tight"
          >
            Tiếp tục với {workspace.cropName}
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#ECF8F0] border border-[#CFE7D7] text-xs font-bold text-[#166534]">
            {contextSummary}
          </span>
        </div>
        <p className="text-[15px] text-[#475569]">
          Chuyển thẳng ngữ cảnh bạn vừa tính sang các phân hệ hỗ trợ tiếp theo trên MEKAGREEN.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
        {cards.map((card) => (
          <article
            key={card.key}
            className="group bg-white rounded-2xl border border-[#DCEAE1] shadow-[0_2px_10px_rgba(6,61,44,0.04)] hover:border-[#86C9A2] hover:shadow-[0_10px_24px_rgba(6,61,44,0.08)] overflow-hidden flex flex-col h-full transition-all duration-200"
          >
            <div className="h-32 sm:h-36 w-full overflow-hidden border-b border-[#E8F1EC] bg-[#F4FAF6] shrink-0">
              <img
                src={card.imageSrc}
                alt={card.imageAlt}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
            </div>

            <div className="p-5 flex flex-col flex-1 justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="font-heading font-bold text-lg text-[#063D2C] leading-snug">
                  {card.title}
                </h3>
                <p className="text-[15px] text-[#475569] leading-relaxed">{card.description}</p>
                {card.note && (
                  <p className="text-xs text-[#64748B] leading-relaxed pt-0.5">{card.note}</p>
                )}
              </div>

              {card.onClick ? (
                <button
                  type="button"
                  onClick={card.onClick}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E6F6EC] hover:border-[#86C9A2] text-[#14532D] text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  to={card.to || '/farming-solutions'}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E6F6EC] hover:border-[#86C9A2] text-[#14532D] text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
        <span>
          Ngữ cảnh cây trồng đồng bộ qua URL{' '}
          <code className="px-1.5 py-0.5 rounded bg-white border border-[#DCEAE1] text-[#14532D] break-all">
            /farming-tools?tool={tool}&amp;crop={workspace.catalogCropSlug}
          </code>
        </span>
        <span className="font-semibold">
          {workspace.hasVerifiedProfile
            ? 'Cây có hồ sơ chuẩn (MySQL)'
            : 'Cây tham chiếu · không tạo hồ sơ giả'}
        </span>
      </div>
    </section>
  )
}

export default ToolEcosystemSection
