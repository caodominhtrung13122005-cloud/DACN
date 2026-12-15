import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Search,
  Sprout,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { MEKA_AI_AVATAR_SRC } from '../../../components/meka-ai/MekaAiAvatar'
import { Skeleton } from '../../../components/ui'
import { CropCatalogIcon } from '../../farming/components/CropCatalogIcon'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { ApiPublicCrop } from '../../farming/types/apiContract'
import type { User } from '../../../types/auth'
import type { FarmerDashboardData } from '../../../types/farmerPortal'
import { formatViNumber } from '../calculators'
import {
  QUICK_POPULAR_CROP_SLUGS,
  filterUnifiedCropDirectory,
  findUnifiedCropBySlug,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'
import type {
  DerivedWorkspaceOverview,
  FarmingToolsWorkspaceState,
  WorkspaceStatusTone,
} from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import {
  ECOSYSTEM_PHOTOS,
  buildCropLibraryUrl,
  buildMapFilterUrl,
  buildOutputSupportUrl,
  getCropPhotoAsset,
} from '../ecosystemLinks'
import orchardDesignPhoto from '../../../assets/tools-coconut-garden-bentre.webp'
import seasonPlannerPhoto from '../../../assets/tools-farmer-digital-garden.webp'
import conditionCheckPhoto from '../../../assets/tools-leaf-pest-inspection.webp'

interface FarmingToolsHubOverviewProps {
  user: User | null
  isAuthenticated: boolean
  cropDirectory: ReadonlyArray<UnifiedCropDirectoryItem>
  workspace: FarmingToolsWorkspaceState
  workspaceOverview: DerivedWorkspaceOverview
  selectedPublishedCrop: ApiPublicCrop | null
  farmerDashboard: FarmerDashboardData | null
  farmerDashboardLoading: boolean
  farmerDashboardError: boolean
  onSelectTool: (tool: FarmingToolKey) => void
  onSelectCropOnHub: (crop: UnifiedCropDirectoryItem) => void
  onOpenCropPicker: () => void
}

type HubCropFilterMode = 'popular' | 'verified'

interface HubToolCardItem {
  key: FarmingToolKey
  title: string
  description: string
  ctaLabel: string
  imageSrc: string
  imageAlt: string
  statusLabel: string
  statusTone: WorkspaceStatusTone
}

function getStatusPillClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') {
    return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
  }
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
  }
  if (tone === 'safe') {
    return 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]'
  }
  return 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]'
}

function getStatusDotClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#DC2626]'
  if (tone === 'warning' || tone === 'recheck') return 'bg-[#D97706]'
  if (tone === 'safe') return 'bg-[#16A34A]'
  return 'bg-[#94A3B8]'
}

/**
 * GĐ3 Redesigned Hub Overview — Trung tâm Công cụ Nông vụ (Phương án C):
 * - Khối 2: Bộ chọn nhanh 52 cây trồng (ngay dưới Hero, trước 3 công cụ) với tìm kiếm & lọc inline.
 * - Khối 3 (Nhóm 1): Bộ 3 công cụ tính toán (Thiết kế vùng trồng -> Kế hoạch mùa vụ -> Đánh giá điều kiện) dùng ảnh thực tế Nam Bộ.
 * - Khối 4 (Nhóm 2): Quản lý sản xuất (Vùng trồng, Mùa vụ, Nhật ký vườn, Nhắc việc) — dữ liệu dashboard thật cho Farmer, 0 API Farmer cho Guest/Buyer.
 * - Khối 5 (Nhóm 3): Thông tin nông nghiệp theo cây đã chọn (Kỹ thuật, Bản đồ, Hỗ trợ đầu ra).
 * - Khối 6 (Nhóm 4): Trợ lý thông minh Meka AI (dùng MekaAiAvatar thật, không chạm RAG FROZEN).
 */
export function FarmingToolsHubOverview({
  user,
  isAuthenticated,
  cropDirectory,
  workspace,
  workspaceOverview,
  selectedPublishedCrop,
  farmerDashboard,
  farmerDashboardLoading,
  farmerDashboardError,
  onSelectTool,
  onSelectCropOnHub,
  onOpenCropPicker,
}: FarmingToolsHubOverviewProps) {
  const { openChatWithPrompt } = useMekaAiChat()
  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const isBuyer = isAuthenticated && user?.role === 'BUYER'

  const [cropSearchQuery, setCropSearchQuery] = useState('')
  const [cropFilterMode, setCropFilterMode] = useState<HubCropFilterMode>('popular')

  const verifiedCropCount = useMemo(
    () => cropDirectory.filter((item) => item.hasVerifiedProfile).length,
    [cropDirectory]
  )

  const popularCrops = useMemo(
    () =>
      QUICK_POPULAR_CROP_SLUGS.map((slug) => findUnifiedCropBySlug(cropDirectory, slug)).filter(
        (c): c is UnifiedCropDirectoryItem => c !== null
      ),
    [cropDirectory]
  )

  const isSearchingCrops = cropSearchQuery.trim().length > 0

  const displayedCrops = useMemo(() => {
    if (isSearchingCrops) {
      return filterUnifiedCropDirectory(cropDirectory, {
        query: cropSearchQuery,
        profileFilter: cropFilterMode === 'verified' ? 'verified' : 'all',
      })
    }
    if (cropFilterMode === 'verified') {
      return filterUnifiedCropDirectory(cropDirectory, { profileFilter: 'verified' })
    }
    return popularCrops
  }, [cropDirectory, cropSearchQuery, cropFilterMode, isSearchingCrops, popularCrops])

  const toolCards: HubToolCardItem[] = [
    {
      key: 'design',
      title: 'Thiết kế vùng trồng',
      description:
        'Quy đổi diện tích (ha, m², công lớn, công nhỏ), tính số cây giống và vẽ sơ đồ liếp – mương 2D.',
      ctaLabel: 'Mở thiết kế vùng trồng',
      imageSrc: orchardDesignPhoto,
      imageAlt: 'Vườn cây ăn trái Nam Bộ bố trí theo hàng và mương tưới thực tế',
      statusLabel: workspaceOverview.planting.hasValidResult
        ? `Ước tính: ${workspaceOverview.planting.shortLabel}`
        : 'Chưa tính trong phiên này',
      statusTone: workspaceOverview.planting.hasValidResult ? 'safe' : 'neutral',
    },
    {
      key: 'season',
      title: 'Kế hoạch mùa vụ',
      description:
        'Lập lịch chăm sóc theo giai đoạn sinh trưởng, dự kiến ngày thu hoạch và lưu nhắc việc tại vườn.',
      ctaLabel: 'Mở kế hoạch mùa vụ',
      imageSrc: seasonPlannerPhoto,
      imageAlt: 'Nhà vườn Nam Bộ theo dõi lịch chăm sóc mùa vụ trên điện thoại ngay tại vườn',
      statusLabel: workspaceOverview.season.hasPlan
        ? `Kế hoạch: ${workspaceOverview.season.shortLabel}`
        : 'Chưa lập lịch trong phiên này',
      statusTone: workspaceOverview.season.hasPlan ? 'safe' : 'neutral',
    },
    {
      key: 'condition',
      title: 'Đánh giá điều kiện canh tác',
      description:
        'Đối chiếu độ mặn nước tưới (‰, g/L, EC) và độ pH đất theo ngưỡng khuyến cáo của từng loại cây.',
      ctaLabel: 'Đánh giá đất & nước',
      imageSrc: conditionCheckPhoto,
      imageAlt: 'Kiểm tra tình trạng lá và điều kiện đất nước canh tác tại vườn Nam Bộ',
      statusLabel:
        workspaceOverview.condition.tone === 'neutral'
          ? 'Chưa nhập số đo'
          : workspaceOverview.condition.shortLabel,
      statusTone: workspaceOverview.condition.tone,
    },
  ]

  const cropPhoto = getCropPhotoAsset(
    workspace.catalogCropSlug,
    workspace.cropName,
    workspace.publishedCropSlug
  )
  const cropLibraryUrl = buildCropLibraryUrl(workspace, 'overview')
  const mapUrl = buildMapFilterUrl(workspace, selectedPublishedCrop, null)
  const outputUrl = buildOutputSupportUrl(workspace, selectedPublishedCrop, null)
  const farmerPortalLoginUrl = `/login?redirect=${encodeURIComponent('/farmer/production-areas')}`

  const infoCards = [
    {
      key: 'technique',
      imageSrc: cropPhoto.src,
      imageAlt: cropPhoto.alt,
      title: `Kỹ thuật trồng & chăm sóc ${workspace.cropName}`,
      description: workspace.hasVerifiedProfile
        ? `Tra cứu quy trình chăm sóc, giai đoạn sinh trưởng và sâu bệnh cho ${workspace.cropName}.`
        : `${workspace.cropName} là cây tham chiếu — tra cứu nhóm cây tương đương trong Thư viện.`,
      ctaLabel: workspace.hasVerifiedProfile ? 'Xem kỹ thuật' : 'Mở Thư viện cây trồng',
      to: cropLibraryUrl,
    },
    {
      key: 'map',
      imageSrc: ECOSYSTEM_PHOTOS.mapLandscape,
      imageAlt: 'Phân bố vùng trồng nông nghiệp Nam Bộ trên bản đồ 8 tỉnh thành',
      title: `Vùng trồng ${workspace.cropName} tại Nam Bộ`,
      description:
        'Xem phân bố vùng trồng và nguồn cung đã công bố trên bản đồ nông nghiệp 8 tỉnh/thành.',
      ctaLabel: 'Xem bản đồ',
      to: mapUrl,
    },
    {
      key: 'output',
      imageSrc: ECOSYSTEM_PHOTOS.outputHandshake,
      imageAlt: 'Kết nối nhu cầu thu mua nông sản Nam Bộ giữa nhà vườn và thương nhân',
      title: `Hỗ trợ đầu ra cho ${workspace.cropName}`,
      description:
        'Tham khảo nhu cầu thu mua đã kiểm duyệt và chuẩn bị kết nối đầu ra trước mùa thu hoạch.',
      ctaLabel: 'Xem Hỗ trợ đầu ra',
      to: outputUrl,
    },
  ]

  const aiQuickPrompts = [
    {
      key: 'care',
      label: `Lưu ý đất & nước tưới cho ${workspace.cropName}`,
      prompt: `Tôi đang trồng ${workspace.cropName} tại Nam Bộ. Nhờ Meka AI tóm tắt các lưu ý quan trọng về pH đất, độ mặn nước tưới và chăm sóc an toàn cho vườn.`,
    },
    {
      key: 'harvest',
      label: `Chăm sóc & thu hoạch ${workspace.cropName}`,
      prompt: `Cho tôi hỏi quy trình chăm sóc giai đoạn thu hoạch và bảo quản ${workspace.cropName} theo tài liệu hiện có trên MEKAGREEN.`,
    },
  ]

  const handleAskMekaAi = (promptText?: string) => {
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      prompt:
        promptText ??
        `Tôi đang trồng ${workspace.cropName} tại Nam Bộ. Nhờ Meka AI gợi ý các lưu ý quan trọng về đất, nước tưới và chăm sóc an toàn cho vườn.`,
    })
  }

  const latestLog = farmerDashboard?.recent_logs?.[0] ?? null

  return (
    <div className="space-y-8">
      {/* KHỐI 2: Bộ chọn nhanh 52 cây trồng (ngay dưới Hero, trước Bộ 3 công cụ) */}
      <section
        id="hub-crop-selector"
        aria-labelledby="hub-quick-crops-heading"
        data-aos="fade-up"
        className="bg-white rounded-2xl border border-[#DCEAE1] p-5 sm:p-6 shadow-[0_1px_3px_rgba(6,61,44,0.05)] space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="hub-quick-crops-heading"
                className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C] tracking-tight"
              >
                Chọn cây bạn đang trồng
              </h2>
              <span
                data-testid="hub-selected-crop-badge"
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-bold ${
                  workspace.hasVerifiedProfile
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {workspace.cropName} ·{' '}
                {workspace.hasVerifiedProfile ? 'Hồ sơ chuẩn' : 'Cây tham chiếu'}
              </span>
            </div>
            <p className="text-[15px] text-[#475569]">
              Chọn 1 trong {cropDirectory.length} cây Nam Bộ để đồng bộ xuyên suốt 3 công cụ và tài
              liệu kỹ thuật bên dưới.
            </p>
          </div>

          <button
            type="button"
            id="hub-open-all-crops-btn"
            onClick={onOpenCropPicker}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:border-[#166534] hover:bg-[#E8F5E9] text-[#063D2C] text-[14px] font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
            <span>Xem đủ {cropDirectory.length} cây (6 nhóm)</span>
          </button>
        </div>

        {/* Inline Search & Quick Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="hub-crop-search-input"
              type="text"
              value={cropSearchQuery}
              onChange={(e) => setCropSearchQuery(e.target.value)}
              placeholder={`Tìm nhanh trong ${cropDirectory.length} cây: xoài, sầu riêng, bưởi, lúa, thanh long...`}
              aria-label="Tìm nhanh cây trồng trong danh mục 52 cây"
              className="w-full h-12 pl-10 pr-10 text-[15px] bg-[#FAFAF7] border border-[#CBD5E1] rounded-xl text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
            {cropSearchQuery && (
              <button
                type="button"
                onClick={() => setCropSearchQuery('')}
                aria-label="Xóa từ khóa tìm cây"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Lọc nhanh danh mục cây trồng"
            className="flex flex-wrap items-center gap-2 shrink-0"
          >
            <button
              type="button"
              id="hub-filter-popular-btn"
              aria-pressed={cropFilterMode === 'popular'}
              onClick={() => setCropFilterMode('popular')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-[14px] font-bold border transition-colors cursor-pointer ${
                cropFilterMode === 'popular'
                  ? 'bg-[#166534] border-[#166534] text-white'
                  : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#166534] hover:bg-[#F4FAF6]'
              }`}
            >
              Phổ biến ({popularCrops.length})
            </button>
            <button
              type="button"
              id="hub-filter-verified-btn"
              aria-pressed={cropFilterMode === 'verified'}
              onClick={() => setCropFilterMode('verified')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-[14px] font-bold border transition-colors cursor-pointer ${
                cropFilterMode === 'verified'
                  ? 'bg-[#166534] border-[#166534] text-white'
                  : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#166534] hover:bg-[#F4FAF6]'
              }`}
            >
              {verifiedCropCount} cây chuẩn
            </button>
          </div>
        </div>

        {/* Crop Grid */}
        {displayedCrops.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#FAFAF7] p-5 text-center space-y-2.5">
            <p className="text-[15px] font-bold text-[#0F172A]">
              Không tìm thấy cây &ldquo;{cropSearchQuery}&rdquo;
            </p>
            <p className="text-[14px] text-[#475569]">
              Thử gõ ngắn hơn (ví dụ: xoai, sau rieng, lua, dua) hoặc mở toàn bộ 52 cây theo 6 nhóm.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCropSearchQuery('')
                  setCropFilterMode('popular')
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] text-[14px] font-semibold text-[#0F172A] cursor-pointer"
              >
                Hiện lại cây phổ biến
              </button>
              <button
                type="button"
                onClick={onOpenCropPicker}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-[14px] font-semibold text-white cursor-pointer"
              >
                Mở danh mục 52 cây
              </button>
            </div>
          </div>
        ) : isSearchingCrops || cropFilterMode === 'verified' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {displayedCrops.slice(0, 15).map((crop) => {
              const isSelected = crop.catalogSlug === workspace.catalogCropSlug
              return (
                <button
                  key={crop.catalogSlug}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectCropOnHub(crop)}
                  className={`min-h-[72px] p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#ECF8F0] border-[#166534] ring-1 ring-[#166534] text-[#063D2C]'
                      : 'bg-white border-[#DCEAE1] text-[#0F172A] hover:border-[#86C9A2] hover:bg-[#F7FCF9]'
                  }`}
                >
                  <CropCatalogIcon slug={crop.catalogSlug} className="w-9 h-9 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] sm:text-[15px] font-bold leading-snug truncate">
                      {crop.name}
                    </div>
                    <div className="text-[12.5px] text-[#475569] truncate">
                      {crop.hasVerifiedProfile ? 'Hồ sơ chuẩn' : crop.categoryName}
                    </div>
                  </div>
                </button>
              )
            })}
            {displayedCrops.length > 15 && (
              <button
                type="button"
                onClick={onOpenCropPicker}
                className="min-h-[72px] p-3 rounded-xl border border-dashed border-[#94A3B8] bg-[#FAFAF7] hover:bg-[#ECF8F0] hover:border-[#166534] text-[#14532D] text-[14px] font-bold flex items-center justify-center text-center cursor-pointer"
              >
                Xem thêm {displayedCrops.length - 15} cây khác →
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {displayedCrops.map((crop) => {
              const isSelected = crop.catalogSlug === workspace.catalogCropSlug
              return (
                <button
                  key={crop.catalogSlug}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectCropOnHub(crop)}
                  className={`min-h-[88px] p-3 rounded-xl border flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#ECF8F0] border-[#166534] text-[#063D2C] ring-1 ring-[#166534]'
                      : 'bg-white border-[#DCEAE1] text-[#1E293B] hover:border-[#86C9A2] hover:bg-[#F7FCF9]'
                  }`}
                >
                  <CropCatalogIcon slug={crop.catalogSlug} className="w-9 h-9 shrink-0" />
                  <span className="text-[14px] font-bold leading-tight">{crop.name}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Honest Per-Crop Data Availability Strip */}
        <div className="rounded-xl bg-[#F4FAF6] border border-[#DCEAE1] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13.5px] text-[#334155]">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#063D2C]">Dữ liệu hiện có cho {workspace.cropName}:</strong>{' '}
              {workspace.fieldAvailability.summaryText}
            </span>
          </div>
          <span className="text-[13px] font-semibold text-[#475569] shrink-0">
            {workspace.hasVerifiedProfile ? 'Thuộc 10 cây hồ sơ chuẩn' : 'Thuộc 42 cây tham chiếu'}
          </span>
        </div>
      </section>

      {/* KHỐI 3 (NHÓM 1): Bộ 3 Công cụ tính toán (Thiết kế -> Mùa vụ -> Điều kiện) */}
      <section
        id="hub-core-tools"
        aria-labelledby="hub-core-tools-heading"
        className="space-y-4 scroll-mt-24"
      >
        <div className="space-y-1">
          <div className="text-[13px] font-bold uppercase tracking-wider text-[#166534]">
            Nhóm 1 · Công cụ tính toán
          </div>
          <h2
            id="hub-core-tools-heading"
            className="font-heading font-extrabold text-[22px] sm:text-[24px] text-[#063D2C] tracking-tight"
          >
            Bộ 3 công cụ hỗ trợ quyết định canh tác
          </h2>
          <p className="text-[15px] text-[#475569]">
            Chọn bất kỳ công cụ nào bạn cần cho{' '}
            <strong className="text-[#063D2C]">{workspace.cropName}</strong> — không bắt buộc làm
            theo thứ tự cố định.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
          {toolCards.map((card, index) => (
            <article
              key={card.key}
              data-testid={`hub-tool-card-${card.key}`}
              data-aos="fade-up"
              data-aos-delay={index * 60}
              className="group bg-white rounded-2xl border border-[#DCEAE1] overflow-hidden shadow-[0_1px_3px_rgba(6,61,44,0.06)] hover:border-[#86C9A2] hover:shadow-[0_8px_20px_rgba(6,61,44,0.08)] transition-all duration-200 flex flex-col h-full"
            >
              <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#E8F1EC] bg-[#F4FAF6] shrink-0">
                <img
                  src={card.imageSrc}
                  alt={card.imageAlt}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>

              <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-4">
                <div className="space-y-2.5">
                  <div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12.5px] font-semibold ${getStatusPillClass(
                        card.statusTone
                      )}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${getStatusDotClass(
                          card.statusTone
                        )}`}
                        aria-hidden="true"
                      />
                      <span>{card.statusLabel}</span>
                    </span>
                  </div>

                  <h3 className="font-heading font-bold text-[20px] sm:text-[21px] text-[#063D2C] leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-[15px] text-[#475569] leading-relaxed">{card.description}</p>
                </div>

                <button
                  type="button"
                  data-testid={`hub-open-tool-${card.key}`}
                  onClick={() => onSelectTool(card.key)}
                  className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* KHỐI 4 (NHÓM 2): Quản lý sản xuất (Vùng trồng · Mùa vụ · Nhật ký vườn · Nhắc việc) */}
      <section
        id="hub-farm-management"
        aria-labelledby="hub-farm-management-heading"
        data-aos="fade-up"
        className="border-t border-[#DCEAE1] pt-7 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[13px] font-bold uppercase tracking-wider text-[#166534]">
              Nhóm 2 · Quản lý sản xuất dài hạn
            </div>
            <h2
              id="hub-farm-management-heading"
              className="font-heading font-extrabold text-[22px] sm:text-[24px] text-[#063D2C] tracking-tight"
            >
              Quản lý khu vườn trên Cổng Nông dân
            </h2>
            <p className="text-[15px] text-[#475569]">
              Lưu lâu dài vùng trồng, theo dõi mùa vụ, ghi nhật ký chăm sóc và nhận nhắc việc định
              kỳ — tách biệt với phần tính toán nhanh phía trên.
            </p>
          </div>

          {isFarmer && (
            <Link
              id="open-farmer-portal-btn"
              to="/farmer"
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#166534] bg-[#166534] hover:bg-[#14532D] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <span>Vào Cổng Nông dân</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>

        {/* Role-Aware Content: FARMER (Real Dashboard Data) | BUYER | GUEST */}
        {isFarmer ? (
          <div className="space-y-3" data-testid="hub-farmer-management-panel">
            {farmerDashboardLoading ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4].map((idx) => (
                  <Skeleton key={idx} className="h-[124px] rounded-2xl" />
                ))}
              </div>
            ) : farmerDashboardError || !farmerDashboard ? (
              <div className="bg-white rounded-2xl border border-[#DCEAE1] p-5 space-y-4">
                <p className="text-[15px] text-[#475569]">
                  Chưa tải được số liệu tóm tắt khu vườn lúc này. Bạn vẫn có thể mở trực tiếp từng
                  mục trong Cổng Nông dân:
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { to: '/farmer/production-areas', label: 'Vùng trồng' },
                    { to: '/farmer/seasons', label: 'Mùa vụ' },
                    { to: '/farmer/logs', label: 'Nhật ký vườn' },
                    { to: '/farmer/calendar', label: 'Nhắc việc chăm sóc' },
                  ].map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="min-h-[48px] px-4 py-3 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E8F5E9] text-[#063D2C] text-[15px] font-bold inline-flex items-center justify-between gap-2 transition-colors"
                    >
                      <span>{item.label}</span>
                      <ArrowRight className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <Link
                    to="/farmer/production-areas"
                    className="group bg-white rounded-2xl border border-[#DCEAE1] hover:border-[#166534] p-4 sm:p-5 shadow-[0_1px_3px_rgba(6,61,44,0.05)] flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-[#334155]">Vùng trồng</span>
                      <MapPin className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-heading font-extrabold text-[26px] text-[#063D2C] tabular-nums leading-tight">
                        {farmerDashboard.kpis.production_areas.active}
                      </div>
                      <p className="text-[13.5px] text-[#475569] mt-0.5 tabular-nums">
                        {farmerDashboard.kpis.production_areas.active > 0
                          ? `Tổng ${formatViNumber(farmerDashboard.kpis.production_areas.active_area_ha, 2)} ha đang canh tác`
                          : farmerDashboard.kpis.production_areas.total > 0
                            ? `${farmerDashboard.kpis.production_areas.total} vùng đang tạm ngưng`
                            : 'Chưa tạo vùng trồng'}
                      </p>
                    </div>
                    <span className="text-[13.5px] font-bold text-[#166534] inline-flex items-center gap-1 group-hover:underline">
                      <span>Quản lý vùng</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </Link>

                  <Link
                    to="/farmer/seasons"
                    className="group bg-white rounded-2xl border border-[#DCEAE1] hover:border-[#166534] p-4 sm:p-5 shadow-[0_1px_3px_rgba(6,61,44,0.05)] flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-[#334155]">Mùa vụ</span>
                      <Sprout className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-heading font-extrabold text-[26px] text-[#063D2C] tabular-nums leading-tight">
                        {farmerDashboard.kpis.seasons.active_tracked}
                      </div>
                      <p className="text-[13.5px] text-[#475569] mt-0.5 tabular-nums">
                        {farmerDashboard.kpis.seasons.upcoming_harvest_30d > 0
                          ? `${farmerDashboard.kpis.seasons.upcoming_harvest_30d} vụ sắp thu (30 ngày)`
                          : `${farmerDashboard.kpis.seasons.total} vụ đã ghi nhận`}
                      </p>
                    </div>
                    <span className="text-[13.5px] font-bold text-[#166534] inline-flex items-center gap-1 group-hover:underline">
                      <span>Xem mùa vụ</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </Link>

                  <Link
                    to="/farmer/logs"
                    className="group bg-white rounded-2xl border border-[#DCEAE1] hover:border-[#166534] p-4 sm:p-5 shadow-[0_1px_3px_rgba(6,61,44,0.05)] flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-[#334155]">Nhật ký vườn</span>
                      <BookOpen className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-heading font-extrabold text-[26px] text-[#063D2C] tabular-nums leading-tight">
                        {farmerDashboard.kpis.farming_logs_total}
                      </div>
                      <p className="text-[13.5px] text-[#475569] mt-0.5 truncate">
                        {latestLog ? `Gần nhất: ${latestLog.title}` : 'Ghi chép chăm sóc hàng ngày'}
                      </p>
                    </div>
                    <span className="text-[13.5px] font-bold text-[#166534] inline-flex items-center gap-1 group-hover:underline">
                      <span>Mở nhật ký</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </Link>

                  <Link
                    to="/farmer/calendar"
                    className="group bg-white rounded-2xl border border-[#DCEAE1] hover:border-[#166534] p-4 sm:p-5 shadow-[0_1px_3px_rgba(6,61,44,0.05)] flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-[#334155]">Nhắc việc</span>
                      <Bell className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="font-heading font-extrabold text-[26px] text-[#063D2C] tabular-nums leading-tight">
                        {farmerDashboard.kpis.reminders.pending}
                      </div>
                      <p className="text-[13.5px] text-[#475569] mt-0.5">
                        {farmerDashboard.kpis.reminders.pending > 0
                          ? 'Công việc đang chờ thực hiện'
                          : 'Chưa có nhắc việc tồn đọng'}
                      </p>
                    </div>
                    <span className="text-[13.5px] font-bold text-[#166534] inline-flex items-center gap-1 group-hover:underline">
                      <span>Xem lịch việc</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </div>

                {farmerDashboard.kpis.production_areas.total === 0 && (
                  <div className="rounded-xl border border-[#CFE7D7] bg-[#ECF8F0] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-[14.5px] text-[#063D2C] font-medium">
                      Bạn chưa có vùng trồng nào trong Cổng Nông dân. Hãy tạo vùng trồng đầu tiên để
                      nạp diện tích tự động vào 3 công cụ.
                    </p>
                    <Link
                      to="/farmer/production-areas/new"
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                    >
                      <span>Tạo vùng trồng mới</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        ) : isBuyer ? (
          <div
            data-testid="hub-buyer-management-panel"
            className="rounded-2xl border border-[#DCEAE1] bg-white shadow-[0_1px_3px_rgba(6,61,44,0.05)] p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#ECF8F0] text-[#166534] border border-[#CFE7D7] flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="font-heading font-bold text-[18px] text-[#063D2C]">
                  Tài khoản Thương nhân
                </h3>
                <p className="text-[15px] text-[#475569] leading-relaxed max-w-2xl">
                  Bạn có thể sử dụng trực tiếp cả 3 công cụ tính toán phía trên. Chức năng lưu vùng
                  trồng, mùa vụ và nhật ký vườn chỉ áp dụng cho tài khoản Nông dân.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to="/buyer"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Vào Cổng Thương nhân</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                to={outputUrl}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E8F5E9] text-[#063D2C] text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Xem Hỗ trợ đầu ra</span>
              </Link>
            </div>
          </div>
        ) : (
          <div
            data-testid="hub-guest-management-panel"
            className="rounded-2xl border border-[#CFE7D7] bg-white shadow-[0_1px_3px_rgba(6,61,44,0.05)] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
          >
            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#ECF8F0] text-[#166534] border border-[#CFE7D7] flex items-center justify-center shrink-0">
                  <CalendarDays className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="font-heading font-bold text-[19px] text-[#063D2C]">
                  Cần lưu kết quả &amp; theo dõi cả mùa vụ?
                </h3>
              </div>
              <p className="text-[15px] text-[#475569] leading-relaxed">
                Bạn có thể tính nhanh ngay tại đây mà không cần tài khoản. Khi muốn quản lý vườn
                lâu dài, hãy đăng nhập tài khoản Nông dân để sử dụng Cổng Nông dân:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5 text-[14px] font-semibold text-[#063D2C]">
                {['Lưu vùng trồng', 'Theo dõi mùa vụ', 'Ghi nhật ký vườn', 'Nhắc việc chăm sóc'].map(
                  (item) => (
                    <div
                      key={item}
                      className="rounded-xl bg-[#F4FAF6] border border-[#DCEAE1] px-3 py-2 text-center"
                    >
                      {item}
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-2.5">
              <Link
                id="open-farmer-portal-btn"
                to={farmerPortalLoginUrl}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Đăng nhập để quản lý vườn</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                to="/register"
                className="w-full min-h-[44px] px-5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[14px] font-bold inline-flex items-center justify-center transition-colors"
              >
                Đăng ký tài khoản Nông dân
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* KHỐI 5 (NHÓM 3): Thông tin nông nghiệp theo cây đã chọn */}
      <section
        id="hub-agri-info"
        aria-labelledby="hub-crop-support-heading"
        data-aos="fade-up"
        className="border-t border-[#DCEAE1] pt-7 space-y-5"
      >
        <div className="space-y-1">
          <div className="text-[13px] font-bold uppercase tracking-wider text-[#166534]">
            Nhóm 3 · Thông tin nông nghiệp
          </div>
          <h2
            id="hub-crop-support-heading"
            className="font-heading font-extrabold text-[22px] sm:text-[24px] text-[#063D2C] tracking-tight"
          >
            Tài liệu kỹ thuật &amp; đầu ra cho {workspace.cropName}
          </h2>
          <p className="text-[15px] text-[#475569]">
            Kết nối trực tiếp ngữ cảnh cây đang chọn sang Thư viện kỹ thuật, Bản đồ vùng trồng và
            Hỗ trợ đầu ra trên MEKAGREEN.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
          {infoCards.map((card) => (
            <article
              key={card.key}
              className="group bg-white rounded-2xl border border-[#DCEAE1] shadow-[0_1px_3px_rgba(6,61,44,0.05)] hover:border-[#86C9A2] hover:shadow-[0_8px_20px_rgba(6,61,44,0.08)] overflow-hidden flex flex-col h-full transition-all duration-200"
            >
              <div className="h-36 sm:h-40 w-full overflow-hidden border-b border-[#E8F1EC] bg-[#F4FAF6] shrink-0">
                <img
                  src={card.imageSrc}
                  alt={card.imageAlt}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>

              <div className="p-5 flex flex-col flex-1 justify-between gap-4">
                <div className="space-y-1.5">
                  <h3 className="font-heading font-bold text-[18px] text-[#063D2C] leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-[15px] text-[#475569] leading-relaxed">{card.description}</p>
                </div>

                <Link
                  to={card.to}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#CFE7D7] bg-[#F4FAF6] hover:bg-[#E8F5E9] hover:border-[#86C9A2] text-[#063D2C] text-[14.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* KHỐI 6 (NHÓM 4): Trợ lý thông minh Meka AI (giữ RAG FROZEN, không trùng 3 công cụ) */}
      <section
        id="hub-meka-ai"
        aria-labelledby="hub-meka-ai-heading"
        data-aos="fade-up"
        className="border-t border-[#DCEAE1] pt-7"
      >
        <div className="rounded-2xl border border-[#CFE7D7] bg-[#ECF8F0] p-5 sm:p-6 shadow-[0_1px_3px_rgba(6,61,44,0.05)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4 max-w-2xl">
            <div
              aria-hidden="true"
              className="w-12 h-12 rounded-full border border-[#CBE3D4] bg-white overflow-hidden shrink-0 flex items-center justify-center shadow-2xs"
            >
              <img
                src={MEKA_AI_AVATAR_SRC}
                alt=""
                draggable={false}
                decoding="async"
                className="w-full h-full object-cover object-[36%_42%]"
              />
            </div>
            <div className="space-y-1.5">
              <div className="text-[13px] font-bold uppercase tracking-wider text-[#166534]">
                Nhóm 4 · Trợ lý thông minh
              </div>
              <h2
                id="hub-meka-ai-heading"
                className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C]"
              >
                Cần Meka AI giải đáp kỹ thuật cho {workspace.cropName}?
              </h2>
              <p className="text-[15px] text-[#334155] leading-relaxed">
                Hỏi nhanh quy trình canh tác, độ mặn hoặc thu hoạch dựa trên tài liệu kỹ thuật
                MEKAGREEN. Meka AI hỗ trợ tư vấn và không thay thế 3 công cụ tính toán phía trên.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
            <button
              type="button"
              id="hub-ask-crop-ai-btn"
              onClick={() => handleAskMekaAi()}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Hỏi Meka AI về {workspace.cropName}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <div className="flex flex-wrap gap-2 justify-start lg:justify-end">
              {aiQuickPrompts.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleAskMekaAi(item.prompt)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#B7DEC4] bg-white hover:bg-[#F4FAF6] hover:border-[#166534] text-[#063D2C] text-[13.5px] font-semibold transition-colors cursor-pointer text-left"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default FarmingToolsHubOverview
