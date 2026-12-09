import { ArrowRight, ClipboardList, Search, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CropCatalogIcon } from '../../farming/components/CropCatalogIcon'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { ApiPublicCrop } from '../../farming/types/apiContract'
import type { User } from '../../../types/auth'
import {
  QUICK_POPULAR_CROP_SLUGS,
  findUnifiedCropBySlug,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'
import type { FarmingToolsWorkspaceState } from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import {
  ECOSYSTEM_PHOTOS,
  buildCropLibraryUrl,
  buildMapFilterUrl,
  buildOutputSupportUrl,
  getCropPhotoAsset,
} from '../ecosystemLinks'

interface FarmingToolsHubOverviewProps {
  user: User | null
  isAuthenticated: boolean
  cropDirectory: ReadonlyArray<UnifiedCropDirectoryItem>
  workspace: FarmingToolsWorkspaceState
  selectedPublishedCrop: ApiPublicCrop | null
  onSelectTool: (tool: FarmingToolKey) => void
  onSelectCropOnHub: (crop: UnifiedCropDirectoryItem) => void
  onOpenCropPicker: () => void
}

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
    description: 'Đất và nước có phù hợp để trồng không?',
    ctaLabel: 'Kiểm tra ngay',
    illustration: ConditionCheckCardIllustration,
  },
  {
    key: 'design',
    title: 'Tính số cây cần trồng',
    description: 'Diện tích này cần bao nhiêu cây giống?',
    ctaLabel: 'Tính số cây',
    illustration: PlantingDesignCardIllustration,
  },
  {
    key: 'season',
    title: 'Lập lịch mùa vụ',
    description: 'Khi nào trồng, chăm sóc và thu hoạch?',
    ctaLabel: 'Lập lịch ngay',
    illustration: SeasonTimelineCardIllustration,
  },
]

/**
 * Unified Design System Hub Overview (Basic · Minimal · Clean):
 * - Preserves Banner + 3 Primary Tool Cards (Condition -> Design -> Season).
 * - Uniform 8-column Crop Selector Grid (large touch targets, flush alignment).
 * - 3 Equal-Height Support Cards aligned cleanly to the 3 tool columns above,
 *   with compact editorial photo headers and aligned secondary buttons.
 * - Balanced 50/50 bottom pair (Cổng Nông dân | Meka AI) with consistent pill buttons.
 */
export function FarmingToolsHubOverview({
  user,
  isAuthenticated,
  cropDirectory,
  workspace,
  selectedPublishedCrop,
  onSelectTool,
  onSelectCropOnHub,
  onOpenCropPicker,
}: FarmingToolsHubOverviewProps) {
  const { openChatWithPrompt } = useMekaAiChat()
  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const isBuyer = isAuthenticated && user?.role === 'BUYER'

  const popularCrops = QUICK_POPULAR_CROP_SLUGS.map((slug) =>
    findUnifiedCropBySlug(cropDirectory, slug)
  ).filter((c): c is UnifiedCropDirectoryItem => c !== null)

  const cropPhoto = getCropPhotoAsset(
    workspace.catalogCropSlug,
    workspace.cropName,
    workspace.publishedCropSlug
  )
  const cropLibraryUrl = buildCropLibraryUrl(workspace, 'overview')
  const mapUrl = buildMapFilterUrl(workspace, selectedPublishedCrop, null)
  const outputUrl = buildOutputSupportUrl(workspace, selectedPublishedCrop, null)
  const farmerPortalPath = isFarmer
    ? '/farmer/production-areas'
    : `/login?redirect=${encodeURIComponent('/farmer/production-areas')}`

  const supportCards = [
    {
      key: 'technique',
      imageSrc: cropPhoto.src,
      imageAlt: cropPhoto.alt,
      title: 'Kỹ thuật trồng và chăm sóc',
      description: workspace.hasVerifiedProfile
        ? `Tra cứu quy trình chăm sóc, giai đoạn sinh trưởng và sâu bệnh cho ${workspace.cropName}.`
        : `${workspace.cropName} là cây tham chiếu — tra cứu nhóm cây tương đương trong Thư viện.`,
      ctaLabel: workspace.hasVerifiedProfile ? 'Xem kỹ thuật' : 'Mở Thư viện',
      to: cropLibraryUrl,
    },
    {
      key: 'map',
      imageSrc: ECOSYSTEM_PHOTOS.mapLandscape,
      imageAlt: 'Phân bố vùng trồng nông nghiệp Nam Bộ trên bản đồ',
      title: `Vùng trồng ${workspace.cropName} tại Nam Bộ`,
      description: 'Khám phá phân bố vùng trồng và nguồn cung công bố trên bản đồ 8 tỉnh/thành.',
      ctaLabel: 'Xem bản đồ',
      to: mapUrl,
    },
    {
      key: 'output',
      imageSrc: ECOSYSTEM_PHOTOS.outputHandshake,
      imageAlt: 'Kết nối nhu cầu thu mua nông sản Nam Bộ',
      title: `Nhu cầu thu mua ${workspace.cropName}`,
      description: 'Tìm hiểu nhu cầu thu mua và chuẩn bị kết nối đầu ra cho mùa thu hoạch.',
      ctaLabel: 'Xem nhu cầu',
      to: outputUrl,
    },
  ]

  const handleOpenCropAi = () => {
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      prompt: `Tôi đang trồng ${workspace.cropName} tại Nam Bộ. Nhờ Meka AI gợi ý các lưu ý quan trọng về đất, nước tưới và chăm sóc an toàn cho vườn.`,
    })
  }

  return (
    <div className="space-y-8">
      {/* 2. Three Primary Tool Cards (Preserved) */}
      <section aria-label="Ba công cụ hỗ trợ nhà vườn">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
          {HUB_TOOL_CARDS.map((card, index) => {
            const Illustration = card.illustration
            return (
              <article
                key={card.key}
                data-aos="fade-up"
                data-aos-delay={index * 60}
                className="bg-white rounded-2xl border border-[#DCEAE1] overflow-hidden shadow-[0_2px_10px_rgba(6,61,44,0.04)] hover:border-[#86C9A2] hover:shadow-[0_10px_24px_rgba(6,61,44,0.08)] transition-all duration-200 flex flex-col h-full"
              >
                <div className="aspect-[18/9.5] w-full overflow-hidden border-b border-[#E8F1EC] bg-[#F4FAF6]">
                  <Illustration />
                </div>

                <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-5">
                  <div className="space-y-1.5">
                    <h2 className="font-heading font-bold text-xl sm:text-[22px] text-[#063D2C] leading-snug">
                      {card.title}
                    </h2>
                    <p className="text-[15px] text-[#475569] leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTool(card.key)}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{card.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* 3. Shared Crop Context Selector (Uniform 8-Column Grid, Easy Tap Targets) */}
      <section
        aria-labelledby="hub-quick-crops-heading"
        data-aos="fade-up"
        className="border-t border-[#DCEAE1] pt-7 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="hub-quick-crops-heading"
                className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C] tracking-tight"
              >
                Chọn cây bạn đang trồng
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  workspace.hasVerifiedProfile
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {workspace.cropName} ·{' '}
                {workspace.hasVerifiedProfile ? 'Hồ sơ chuẩn' : 'Cây tham chiếu'}
              </span>
            </div>
            <p className="text-[15px] text-[#475569] mt-1">
              Chọn một lần để sử dụng xuyên suốt các công cụ.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCropPicker}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-white hover:border-[#166534] hover:bg-[#F4FAF6] text-[#14532D] text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Xem đủ {cropDirectory.length} cây</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {popularCrops.map((crop) => {
            const isSelected = crop.catalogSlug === workspace.catalogCropSlug
            return (
              <button
                key={crop.catalogSlug}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCropOnHub(crop)}
                className={`min-h-[84px] p-3 rounded-xl border flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#ECF8F0] border-[#15803D] text-[#063D2C] ring-1 ring-[#15803D] shadow-2xs'
                    : 'bg-white border-[#DCEAE1] text-[#1E293B] hover:border-[#86C9A2] hover:bg-[#F7FCF9]'
                }`}
              >
                <CropCatalogIcon slug={crop.catalogSlug} className="w-8 h-8 shrink-0" />
                <span className="text-sm font-bold leading-tight">{crop.name}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* 4. "Hỗ trợ canh tác [Tên cây]" — 3 Equal-Height Cards Aligned with Tool Columns Above */}
      <section
        aria-labelledby="hub-crop-support-heading"
        data-aos="fade-up"
        className="border-t border-[#DCEAE1] pt-7 space-y-5"
      >
        <div>
          <h2
            id="hub-crop-support-heading"
            className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C] tracking-tight"
          >
            Hỗ trợ canh tác {workspace.cropName}
          </h2>
          <p className="text-[15px] text-[#475569] mt-1">
            Tìm hiểu kỹ thuật và chuẩn bị đầu ra cho cây bạn đang trồng.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
          {supportCards.map((card) => (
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
                </div>

                <Link
                  to={card.to}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E6F6EC] hover:border-[#86C9A2] text-[#14532D] text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. Balanced 50/50 Bottom Pair: Quản lý khu vườn | Cần Meka AI hỗ trợ? */}
      <section
        aria-label="Quản lý khu vườn và Meka AI"
        data-aos="fade-up"
        className="border-t border-[#DCEAE1] pt-7 grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 items-stretch"
      >
        {isBuyer ? (
          <div className="rounded-2xl border border-[#DCEAE1] bg-white shadow-[0_2px_10px_rgba(6,61,44,0.04)] p-6 flex flex-col justify-between gap-5 h-full">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#ECF8F0] text-[#166534] border border-[#CFE7D7] flex items-center justify-center">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-heading font-bold text-xl text-[#063D2C]">
                Tài khoản Thương nhân
              </h2>
              <p className="text-[15px] text-[#475569] leading-relaxed">
                Bạn có thể dùng cả 3 công cụ tại đây. Chức năng lưu vùng trồng và lịch mùa vụ chỉ
                dành cho tài khoản Nông dân.
              </p>
            </div>
            <div>
              <Link
                to={outputUrl}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#166534] hover:bg-[#14532D] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                <span>Vào Hỗ trợ đầu ra</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#0B5D3B] bg-gradient-to-r from-[#0C5E3B] via-[#127448] to-[#1A8A56] text-white shadow-[0_2px_10px_rgba(6,61,44,0.06)] p-6 flex flex-col justify-between gap-5 h-full">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white/15 text-white flex items-center justify-center">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="font-heading font-bold text-xl text-white">Quản lý khu vườn</h2>
              <p className="text-[15px] text-emerald-50/95 leading-relaxed">
                Lưu diện tích vùng trồng, lịch mùa vụ và nhắc việc chăm sóc từ các công cụ phía trên.
              </p>
            </div>
            <div>
              <Link
                id="open-farmer-portal-btn"
                to={farmerPortalPath}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-white hover:bg-[#EAF8EF] text-[#063D2C] text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors"
              >
                <span>Vào Cổng Nông dân</span>
                <ArrowRight className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-[#CBEAD5] bg-gradient-to-r from-[#E3F5EA] via-[#EAF8EF] to-[#E0F3E7] shadow-[0_2px_10px_rgba(6,61,44,0.04)] p-6 flex flex-col justify-between gap-5 h-full">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-white text-[#166534] border border-[#CFE7D7] flex items-center justify-center">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-heading font-bold text-xl text-[#063D2C]">Cần Meka AI hỗ trợ?</h2>
            <p className="text-[15px] text-[#334155] leading-relaxed">
              Hỏi nhanh về đất, nước tưới và cách chăm sóc{' '}
              <strong className="text-[#063D2C]">{workspace.cropName}</strong> bạn đang chọn.
            </p>
          </div>
          <div>
            <button
              type="button"
              id="hub-ask-crop-ai-btn"
              onClick={handleOpenCropAi}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#13794B] hover:bg-[#0E623C] text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <span>Hỏi về chăm sóc {workspace.cropName}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default FarmingToolsHubOverview
