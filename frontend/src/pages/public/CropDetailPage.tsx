import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'

import {
  PUBLIC_CATEGORIES,
  PUBLIC_CROPS,
  PUBLIC_ISSUES,
  PUBLIC_SOURCES,
} from '../../data/farming/publicDataset'

import { CropDetailWorkspace } from '../../features/farming/library/CropDetailWorkspace'
import type { DetailedCropItem } from '../../features/farming/library/types'
import { WorkspaceButton, WorkspacePageHeader } from '../../features/farming/ui'

export function CropDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()

  // Find verified crop in public dataset only
  const verifiedCrop = useMemo<DetailedCropItem | null>(() => {
    if (!slug) return null

    const found = PUBLIC_CROPS.find((c) => c.slug === slug)
    if (!found) return null

    const category = PUBLIC_CATEGORIES.find((cat) => cat.key === found.categoryKey)
    const issues = PUBLIC_ISSUES.filter((i) =>
      i.applicableCropIds.includes(found.id)
    )
    const sources = PUBLIC_SOURCES.filter((s) =>
      (found.sourceIds || []).includes(s.id)
    )

    return {
      id: found.id,
      slug: found.slug,
      commonName: found.commonName,
      scientificName: found.scientificName,
      categoryKey: found.categoryKey,
      categoryName: category?.name || 'Cây trồng Nam Bộ',
      shortDescription: found.shortDescription,
      region: 'Đồng bằng sông Cửu Long & Đông Nam Bộ',
      approximateDuration: found.growthStages?.length
        ? `${found.growthStages.length} giai đoạn sinh trưởng`
        : 'Theo mùa vụ khuyến nông',
      salinityTolerance: 'Tham chiếu theo quy trình SOFRI',
      soilRequirements: found.soilRequirements,
      climateRequirements: found.climateRequirements,
      growthStages: found.growthStages,
      commonIssues: issues,
      sources: sources,
      isDemo: false,
    }
  }, [slug])

  // If crop is not found in public approved dataset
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
            description="Hồ sơ cây trồng bạn tìm kiếm hiện chưa được thẩm định công bố hoặc không tồn tại trong hệ sinh thái dữ liệu đã duyệt của MEKAGREEN."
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
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Theo quy chuẩn Publication Gate của MEKAGREEN, các hồ sơ ở trạng thái dự thảo (draft) hoặc đang đối soát (source_checked) tuyệt đối không được hiển thị công khai nhằm bảo vệ nông dân khỏi thông tin chưa được kiểm chứng chuyên môn.
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <Link to="/farming-solutions">
                <WorkspaceButton
                  variant="primary"
                  size="md"
                  icon={<ArrowLeft className="w-4 h-4" />}
                >
                  Quay lại Trung tâm Giải pháp canh tác
                </WorkspaceButton>
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] pt-20 sm:pt-24 pb-10 md:pb-14">
      <div className="max-w-7xl xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <CropDetailWorkspace
          crop={verifiedCrop}
          onBack={() => navigate('/farming-solutions')}
        />
      </div>
    </div>
  )
}

export default CropDetailPage
