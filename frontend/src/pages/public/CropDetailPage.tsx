import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { buildCleanFarmingAiPrompt } from '../../data/farming/cropCatalog'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'
import { CropDetailWorkspace } from '../../features/farming/library/CropDetailWorkspace'
import type { DetailedCropItem } from '../../features/farming/library/types'
import type { CropCategoryKey } from '../../features/farming/types'
import { WorkspaceButton, WorkspacePageHeader } from '../../features/farming/ui'
import { Skeleton } from '../../components/ui'
import {
  cropLibraryService,
  type PublicCropDetailApiResponse,
} from '../../services/api/cropLibraryService'
import { getSalinityProfileBySlug } from '../../features/farming-tools/salinityThresholds'

const VALID_CATEGORY_KEYS = new Set<CropCategoryKey>([
  'fruit',
  'vegetable',
  'food_crop',
  'industrial',
  'legume',
  'flower_ornamental',
])

function buildVerifiedSalinityMeta(slug: string): {
  salinityTolerance: string
  salinityToleranceNote: string
} {
  const profile = getSalinityProfileBySlug(slug)
  if (!profile || profile.stages.length === 0) {
    return {
      salinityTolerance: 'Chưa có số đo cụ thể',
      salinityToleranceNote:
        'Nguồn hiện có chưa ghi mức mặn cụ thể · Xem tài liệu thẩm định',
    }
  }

  if (profile.stages.length === 1) {
    const rule = profile.stages[0]
    const safeStr = rule.safeMaxPpt.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
    const warnStr = rule.warningMaxPpt.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
    return {
      salinityTolerance: `An toàn ≤ ${safeStr}‰`,
      salinityToleranceNote: `Cảnh báo ≤ ${warnStr}‰ (${rule.label.toLowerCase()}) · Nguồn: ${profile.sourceOrg}`,
    }
  }

  const stageSummary = profile.stages
    .map((s) => {
      const safeStr = s.safeMaxPpt.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
      const shortLabel = s.key === 'ma-lam-dong' ? 'mạ/trỗ' : 'đẻ nhánh'
      return `≤ ${safeStr}‰ (${shortLabel})`
    })
    .join(' · ')

  return {
    salinityTolerance: stageSummary,
    salinityToleranceNote: `Phân theo giai đoạn sinh trưởng · Nguồn: ${profile.sourceOrg}`,
  }
}

function mapApiDetailToWorkspaceItem(data: PublicCropDetailApiResponse): DetailedCropItem {
  const categoryKey: CropCategoryKey =
    data.category?.key && VALID_CATEGORY_KEYS.has(data.category.key as CropCategoryKey)
      ? (data.category.key as CropCategoryKey)
      : 'fruit'
  const salinityMeta = buildVerifiedSalinityMeta(data.slug)

  return {
    id: String(data.id),
    slug: data.slug,
    commonName: data.common_name,
    scientificName: data.scientific_name || undefined,
    categoryKey,
    categoryName: data.category?.name || 'Cây trồng Nam Bộ',
    shortDescription: data.short_description,
    region: data.regional_suitability || 'Đồng bằng sông Cửu Long & Đông Nam Bộ',
    approximateDuration:
      data.growth_stages.length > 0
        ? `${data.growth_stages.length} giai đoạn sinh trưởng`
        : 'Theo mùa vụ khuyến nông',
    salinityTolerance: salinityMeta.salinityTolerance,
    salinityToleranceNote: salinityMeta.salinityToleranceNote,
    standards: ['Hồ sơ đã thẩm định nguồn'],
    soilRequirements: data.soil_requirements || undefined,
    climateRequirements: data.climate_requirements || undefined,
    growthStages: data.growth_stages.map((stage) => ({
      id: stage.stage_code || `stage-${stage.order_index}`,
      name: stage.stage_name,
      order: stage.order_index,
      approximateDurationDays: stage.approximate_duration_days || undefined,
      description: stage.description || undefined,
      keyCareTasks: stage.key_care_tasks || [],
      sensitiveIssues: stage.sensitive_issues || [],
    })),
    commonIssues: [],
    sources: data.sources.map((src) => ({
      id: src.code,
      title: src.title,
      authorOrganization: src.author_organization,
      publisher: src.publisher,
      legalDecisionNo: src.legal_decision_no || undefined,
      url: src.url || '',
      accessedAt: src.accessed_at || undefined,
      scope: src.scope,
      supportedTopics: src.supported_topics || [],
      unsupportedTopics: [],
    })),
    isDemo: false,
  }
}

export function CropDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { openChatWithPrompt } = useMekaAiChat()

  const [verifiedCrop, setVerifiedCrop] = useState<DetailedCropItem | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function fetchDetail() {
      if (!slug) {
        setVerifiedCrop(null)
        setLoading(false)
        return
      }

      try {
        setLoading(true)
        const apiDetail = await cropLibraryService.getPublicCropDetail(slug)
        if (!active) return
        setVerifiedCrop(mapApiDetailToWorkspaceItem(apiDetail))
      } catch {
        // 404 (draft / unpublished / not found) or network error -> strictly show safe unpublished gate
        if (active) {
          setVerifiedCrop(null)
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void fetchDetail()

    return () => {
      active = false
    }
  }, [slug])

  if (loading) {
    return (
      <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] pt-20 sm:pt-24 pb-10 md:pb-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
          <Skeleton variant="rectangular" height={110} />
          <Skeleton variant="rectangular" height={56} />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Skeleton variant="rectangular" height={88} />
            <Skeleton variant="rectangular" height={88} />
            <Skeleton variant="rectangular" height={88} />
            <Skeleton variant="rectangular" height={88} />
          </div>
          <Skeleton variant="rectangular" height={200} />
        </div>
      </div>
    )
  }

  if (!verifiedCrop) {
    return (
      <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] pt-20 sm:pt-24 pb-10 md:pb-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          <WorkspacePageHeader
            breadcrumbs={[
              { label: 'Giải pháp canh tác', href: '/farming-solutions' },
              { label: 'Thư viện cây trồng', href: '/farming-solutions#knowledge-search' },
              { label: slug || 'Hồ sơ', current: true },
            ]}
            title="Hồ sơ chưa được công bố"
            description="Hồ sơ cây trồng bạn tìm kiếm hiện chưa được thẩm định công bố hoặc không tồn tại trong thư viện dữ liệu đã duyệt của MEKAGREEN."
            regionBadge="Nam Bộ (ĐBSCL & Đông Nam Bộ)"
          />

          <div className="p-8 sm:p-12 border-2 border-dashed border-stone-200/90 rounded-2xl bg-white shadow-xs text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8 stroke-[1.5]" aria-hidden="true" />
            </div>

            <div className="space-y-2 max-w-lg mx-auto">
              <h3 className="font-heading font-bold text-slate-900 text-lg sm:text-xl">
                Quy tắc an toàn công bố kiến thức nông học
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                MEKAGREEN chỉ công bố hồ sơ cây trồng sau khi hoàn tất đối chiếu tài liệu từ viện nghiên cứu hoặc cơ quan khuyến nông và được Quản trị viên duyệt công bố.
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <WorkspaceButton
                variant="primary"
                size="md"
                icon={<ArrowLeft className="w-4 h-4" />}
                onClick={() => navigate('/farming-solutions')}
              >
                Quay lại Giải pháp canh tác
              </WorkspaceButton>

              <button
                type="button"
                onClick={() =>
                  openChatWithPrompt({
                    cropSlug: slug || '',
                    cropName: slug ? slug.replace(/-/g, ' ') : 'Cây trồng Nam Bộ',
                    prompt: buildCleanFarmingAiPrompt(
                      slug ? slug.replace(/-/g, ' ') : 'cây trồng Nam Bộ',
                      'planting_care'
                    ),
                  })
                }
                className="inline-flex items-center px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-sm font-semibold transition-colors cursor-pointer"
              >
                Hỏi Meka AI về cây trồng này
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] pt-20 sm:pt-24 pb-10 md:pb-14">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <CropDetailWorkspace
          crop={verifiedCrop}
          onBack={() => navigate('/farming-solutions#knowledge-search')}
        />
      </div>
    </div>
  )
}

export default CropDetailPage
