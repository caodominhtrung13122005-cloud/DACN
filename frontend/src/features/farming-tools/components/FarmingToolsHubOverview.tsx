import { ArrowRight, Search } from 'lucide-react'
import { CropCatalogIcon } from '../../farming/components/CropCatalogIcon'
import { FarmingCoreModulesSection } from '../../farming/components/FarmingCoreModulesSection'
import type { User } from '../../../types/auth'
import {
  QUICK_POPULAR_CROP_SLUGS,
  findUnifiedCropBySlug,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'
import type { FarmingToolKey } from './FarmingToolsBanner'

interface FarmingToolsHubOverviewProps {
  user: User | null
  isAuthenticated: boolean
  cropDirectory: ReadonlyArray<UnifiedCropDirectoryItem>
  selectedCatalogSlug: string
  onSelectTool: (tool: FarmingToolKey) => void
  onQuickPickCrop: (crop: UnifiedCropDirectoryItem) => void
  onOpenCropPicker: () => void
}

/**
 * Neutral functional illustration for Water Salinity & Soil pH check:
 * Intentionally avoids showing a specific numeric salinity/danger threshold without a crop
 * so farmers are never confused when entering a different crop.
 */
function ConditionCheckCardIllustration() {
  return (
    <svg
      viewBox="0 0 360 184"
      className="w-full h-full block"
      role="img"
      aria-label="Minh họa thang đối chiếu độ mặn nước tưới và độ pH đất theo từng loại cây"
    >
      <rect width="360" height="184" fill="#F3FAF6" />
      <rect x="20" y="20" width="152" height="144" rx="12" fill="#FFFFFF" stroke="#CFE7D7" strokeWidth="1.5" />
      <text x="34" y="44" fontSize="12" fontWeight="700" fill="#063D2C">
        Độ mặn nước tưới
      </text>
      <text x="34" y="64" fontSize="11" fontWeight="500" fill="#64748B">
        Đo tại mương (‰, g/L)
      </text>
      <rect x="34" y="82" width="124" height="12" rx="6" fill="#E2E8F0" />
      <rect x="34" y="82" width="44" height="12" rx="6" fill="#22C55E" />
      <rect x="78" y="82" width="38" height="12" fill="#F59E0B" />
      <rect x="116" y="82" width="42" height="12" rx="6" fill="#EF4444" />
      <text x="30" y="112" fontSize="8.5" fontWeight="700" fill="#166534">
        An toàn
      </text>
      <text x="95" y="112" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#B45309">
        Cảnh báo
      </text>
      <text x="163" y="112" textAnchor="end" fontSize="8.5" fontWeight="700" fill="#B91C1C">
        Ngưng tưới
      </text>
      <text x="34" y="144" fontSize="10.5" fontWeight="600" fill="#475569">
        Ngưỡng riêng từng cây
      </text>

      <rect x="188" y="20" width="152" height="144" rx="12" fill="#FFFFFF" stroke="#CFE7D7" strokeWidth="1.5" />
      <text x="202" y="44" fontSize="12" fontWeight="700" fill="#063D2C">
        Độ pH đất
      </text>
      <text x="202" y="64" fontSize="11" fontWeight="500" fill="#64748B">
        Thang đo đất (0 – 14)
      </text>
      <rect x="202" y="82" width="124" height="12" rx="6" fill="#E2E8F0" />
      <rect x="242" y="82" width="44" height="12" rx="4" fill="#16A34A" />
      <circle cx="264" cy="88" r="7" fill="#063D2C" stroke="#FFFFFF" strokeWidth="2" />
      <text x="202" y="112" fontSize="10" fontWeight="700" fill="#B45309">
        Chua
      </text>
      <text x="264" y="112" textAnchor="middle" fontSize="10" fontWeight="700" fill="#166534">
        Phù hợp
      </text>
      <text x="326" y="112" textAnchor="end" fontSize="10" fontWeight="700" fill="#1D4ED8">
        Kiềm
      </text>
      <text x="202" y="144" fontSize="10.5" fontWeight="600" fill="#475569">
        Đối chiếu theo nguồn
      </text>
    </svg>
  )
}

function PlantingDesignCardIllustration() {
  return (
    <svg
      viewBox="0 0 360 184"
      className="w-full h-full block"
      role="img"
      aria-label="Minh họa sơ đồ bố trí liếp trồng, mương tưới và cây giống"
    >
      <rect width="360" height="184" fill="#F2FBF5" />
      <rect x="24" y="22" width="312" height="140" rx="12" fill="#FFFFFF" stroke="#86C9A2" strokeWidth="1.5" />
      <rect x="30" y="28" width="24" height="128" rx="6" fill="#F5EFE4" stroke="#DECBAE" strokeWidth="1" />
      <text x="42" y="92" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#785A32" transform="rotate(-90 42 92)">
        Lối đi
      </text>
      <rect x="60" y="30" width="270" height="48" rx="7" fill="#E6F6EC" stroke="#A7DEC0" strokeWidth="1" />
      <rect x="60" y="82" width="270" height="22" rx="6" fill="#D8EEFE" stroke="#93C5FD" strokeWidth="1" />
      <text x="195" y="96.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1D4ED8">
        Mương tưới
      </text>
      <rect x="60" y="108" width="270" height="48" rx="7" fill="#E6F6EC" stroke="#A7DEC0" strokeWidth="1" />
      {[92, 146, 200, 254, 304].map((cx) => (
        <g key={`top-${cx}`}>
          <circle cx={cx} cy={54} r="13" fill="#2E8B57" opacity="0.92" />
          <circle cx={cx - 3} cy={51} r="5.5" fill="#6EE7B7" opacity="0.55" />
          <circle cx={cx} cy={54} r="2.5" fill="#064E3B" />
        </g>
      ))}
      {[92, 146, 200, 254, 304].map((cx) => (
        <g key={`bot-${cx}`}>
          <circle cx={cx} cy={132} r="13" fill="#2E8B57" opacity="0.92" />
          <circle cx={cx - 3} cy={129} r="5.5" fill="#6EE7B7" opacity="0.55" />
          <circle cx={cx} cy={132} r="2.5" fill="#064E3B" />
        </g>
      ))}
    </svg>
  )
}

function SeasonTimelineCardIllustration() {
  return (
    <svg
      viewBox="0 0 360 184"
      className="w-full h-full block"
      role="img"
      aria-label="Minh họa lịch chăm sóc các giai đoạn và ngày thu hoạch dự kiến"
    >
      <rect width="360" height="184" fill="#F4FAF6" />
      <rect x="20" y="20" width="320" height="144" rx="12" fill="#FFFFFF" stroke="#CFE7D7" strokeWidth="1.5" />
      <rect x="36" y="40" width="134" height="28" rx="8" fill="#DCFCE7" stroke="#86EFAC" strokeWidth="1" />
      <text x="103" y="58" textAnchor="middle" fontSize="11" fontWeight="700" fill="#14532D">
        Chăm sóc &amp; Ra hoa
      </text>
      <rect x="114" y="80" width="136" height="28" rx="8" fill="#D1FAE5" stroke="#6EE7B7" strokeWidth="1" />
      <text x="182" y="98" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065F46">
        Đậu trái &amp; Nuôi trái
      </text>
      <rect x="196" y="120" width="128" height="28" rx="8" fill="#FEF3C7" stroke="#FCD34D" strokeWidth="1" />
      <text x="260" y="138" textAnchor="middle" fontSize="11" fontWeight="700" fill="#92400E">
        Dự kiến thu hoạch
      </text>
    </svg>
  )
}

interface HubToolCardItem {
  key: FarmingToolKey
  title: string
  description: string
  ctaLabel: string
  illustration: () => React.JSX.Element
}

const HUB_TOOL_CARDS: HubToolCardItem[] = [
  {
    key: 'condition',
    title: 'Kiểm tra đất và nước',
    description: 'Xem đất và nước có phù hợp với cây trồng.',
    ctaLabel: 'Kiểm tra ngay',
    illustration: ConditionCheckCardIllustration,
  },
  {
    key: 'design',
    title: 'Tính số cây cần trồng',
    description: 'Tính số cây giống và bố trí khu vườn.',
    ctaLabel: 'Tính số cây',
    illustration: PlantingDesignCardIllustration,
  },
  {
    key: 'season',
    title: 'Lập lịch mùa vụ',
    description: 'Biết khi nào chăm sóc và thu hoạch.',
    ctaLabel: 'Lập lịch ngay',
    illustration: SeasonTimelineCardIllustration,
  },
]

/**
 * Farmer-First Hub Overview (GĐ7.3c):
 * - Zero Step 1/2/3 labels (never forces sequential usage)
 * - Short, clear Vietnamese copy (16–18px) & large 48–52px CTA buttons
 * - Quick 52-crop shortcut strip right on Hub
 * - Compact Farmer Portal connection row
 */
export function FarmingToolsHubOverview({
  user,
  isAuthenticated,
  cropDirectory,
  selectedCatalogSlug,
  onSelectTool,
  onQuickPickCrop,
  onOpenCropPicker,
}: FarmingToolsHubOverviewProps) {
  const isBuyer = isAuthenticated && user?.role === 'BUYER'

  const popularCrops = QUICK_POPULAR_CROP_SLUGS.map((slug) =>
    findUnifiedCropBySlug(cropDirectory, slug)
  ).filter((c): c is UnifiedCropDirectoryItem => c !== null)

  return (
    <div className="space-y-8">
      {/* 1. Three Primary Tool Cards */}
      <section aria-label="Ba công cụ hỗ trợ nhà vườn">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
          {HUB_TOOL_CARDS.map((card) => {
            const Illustration = card.illustration
            return (
              <article
                key={card.key}
                className="bg-white rounded-2xl border border-[#DCEAE1] overflow-hidden shadow-[0_2px_10px_rgba(6,61,44,0.04)] hover:border-[#86C9A2] hover:shadow-[0_10px_24px_rgba(6,61,44,0.08)] transition-all duration-200 flex flex-col"
              >
                <div className="aspect-[18/9.5] w-full overflow-hidden border-b border-[#E8F1EC] bg-[#F4FAF6]">
                  <Illustration />
                </div>

                <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-5">
                  <div className="space-y-2">
                    <h2 className="font-heading font-bold text-xl sm:text-[22px] text-[#063D2C] leading-snug">
                      {card.title}
                    </h2>
                    <p className="text-base text-[#334155] leading-relaxed">{card.description}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTool(card.key)}
                    className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{card.ctaLabel}</span>
                    <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* 2. Quick 52-Crop Strip (1-tap selection for common Southern crops) */}
      <section
        aria-labelledby="hub-quick-crops-heading"
        className="bg-white rounded-2xl border border-[#DCEAE1] p-5 sm:p-6 space-y-4 shadow-[0_2px_10px_rgba(6,61,44,0.03)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2
              id="hub-quick-crops-heading"
              className="font-heading font-bold text-xl text-[#063D2C]"
            >
              Chọn nhanh cây bạn đang trồng
            </h2>
            <p className="text-[15px] text-[#475569] mt-0.5">
              Bấm vào tên cây để bắt đầu tính số cây cần trồng ngay.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCropPicker}
            className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#166534] bg-[#F4FAF6] hover:bg-[#ECF8F0] text-[#14532D] text-[15px] font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Xem đủ {cropDirectory.length} cây</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {popularCrops.map((crop) => {
            const isSelected = crop.catalogSlug === selectedCatalogSlug
            return (
              <button
                key={crop.catalogSlug}
                type="button"
                onClick={() => onQuickPickCrop(crop)}
                className={`min-h-[88px] p-3 rounded-xl border flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#ECF8F0] border-[#15803D] ring-1 ring-[#15803D]'
                    : 'bg-[#FAFAF8] border-[#E2E8F0] hover:border-[#86C9A2] hover:bg-[#F5FBF7]'
                }`}
              >
                <CropCatalogIcon slug={crop.catalogSlug} className="w-10 h-10 shrink-0" />
                <span className="text-sm font-bold text-[#0F172A] leading-tight">
                  {crop.name}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* 3. Compact Farmer Portal Section */}
      <section aria-label="Cổng Nông dân">
        {isBuyer ? (
          <div className="rounded-2xl border border-[#DCEAE1] bg-white p-5 sm:p-6">
            <h2 className="font-heading font-bold text-lg sm:text-xl text-[#063D2C]">
              Tài khoản Thương nhân
            </h2>
            <p className="text-base text-[#475569] mt-1">
              Bạn có thể sử dụng miễn phí cả 3 công cụ tính toán tại đây. Chức năng lưu vùng trồng
              và lịch mùa vụ chỉ dành cho tài khoản Nông dân.
            </p>
          </div>
        ) : (
          <FarmingCoreModulesSection user={user} isAuthenticated={isAuthenticated} />
        )}
      </section>
    </div>
  )
}

export default FarmingToolsHubOverview
