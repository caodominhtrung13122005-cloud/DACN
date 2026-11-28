import { useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  Droplets,
  Layers,
  MapPin,
  ShieldCheck,
  Sprout,
} from 'lucide-react'

import {
  WorkspaceButton,
  WorkspacePageHeader,
  WorkspaceSectionHeader,
  WorkspaceStatusIndicator,
  WorkspaceTabs,
} from '../ui'

import { GrowthStageTimeline } from './GrowthStageTimeline'
import { CropIssuesViewer } from './CropIssuesViewer'
import { KnowledgeSourceViewer } from './KnowledgeSourceViewer'
import type { CropDetailWorkspaceProps } from './types'

export function CropDetailWorkspace({
  crop,
  onBack,
  isDemoMode = false,
  className = '',
}: CropDetailWorkspaceProps) {
  const initialTab = (() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('tab')
      if (p === 'stages' || p === 'issues' || p === 'sources') return p
    }
    return 'overview'
  })()
  const [activeTab, setActiveTab] = useState<string>(initialTab)

  // Map issue ID -> human-readable issue name from verified commonIssues
  const issueNameMap: Record<string, string> = {}
  for (const issue of crop.commonIssues || []) {
    issueNameMap[issue.id] = issue.name
  }

  // Extract verified watering & fertilizing tasks from growthStages (zero invented content)
  const wateringAndFertilizingTasks: Array<{ stageName: string; task: string }> = []
  for (const stage of crop.growthStages || []) {
    for (const task of stage.keyCareTasks || []) {
      if (/(tưới|nước|mương|phân|vôi|bón|rơm rạ|giữ ẩm)/i.test(task)) {
        wateringAndFertilizingTasks.push({ stageName: stage.name, task })
      }
    }
  }

  return (
    <div className={`space-y-8 ${className}`}>
      {/* Top Header Banner */}
      <WorkspacePageHeader
        breadcrumbs={[
          { label: 'Giải pháp canh tác', href: '/farming-solutions' },
          { label: 'Thư viện cây trồng', href: '/farming-solutions#knowledge-search' },
          { label: crop.commonName, current: true },
        ]}
        title={crop.commonName}
        description={
          crop.scientificName ? (
            <span className="italic font-serif text-slate-500">
              {crop.scientificName}
            </span>
          ) : undefined
        }
        regionBadge="Nam Bộ (ĐBSCL & Đông Nam Bộ)"
        statusBadge={
          isDemoMode || crop.isDemo ? (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300">
              Dữ liệu minh họa (DEMO)
            </span>
          ) : (
            <WorkspaceStatusIndicator status="active" label="Đã thẩm định công bố" size="sm" />
          )
        }
        secondaryActions={
          onBack && (
            <WorkspaceButton
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="w-4 h-4" />}
              onClick={onBack}
            >
              Quay lại danh mục
            </WorkspaceButton>
          )
        }
      />

      {/* Navigation Tabs for 5 Zones */}
      <div className="border-b border-stone-200">
        <WorkspaceTabs
          variant="underline"
          size="md"
          activeTab={activeTab}
          onTabChange={setActiveTab}
          tabs={[
            { id: 'overview', label: '1. Tổng quan & Thổ nhưỡng', icon: <Compass className="w-4 h-4" /> },
            { id: 'stages', label: '2. Các giai đoạn sinh trưởng', icon: <Calendar className="w-4 h-4" />, badge: crop.growthStages?.length },
            { id: 'issues', label: '3. Sâu bệnh hại Nam Bộ', icon: <AlertTriangle className="w-4 h-4" />, badge: crop.commonIssues?.length },
            { id: 'sources', label: '4. Nguồn thẩm định', icon: <BookOpen className="w-4 h-4" />, badge: crop.sources?.length },
          ]}
        />
      </div>

      {/* ==================================================================== */}
      {/* ZONE 1 & 2: OVERVIEW & GROWING CONDITIONS                            */}
      {/* ==================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Key Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs space-y-1">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Vùng trọng điểm</span>
              </span>
              <div className="font-heading font-bold text-slate-900 text-sm sm:text-base">
                {crop.region}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs space-y-1">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Chu kỳ vụ</span>
              </span>
              <div className="font-heading font-bold text-slate-900 text-sm sm:text-base">
                {crop.approximateDuration}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs space-y-1">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                <span>Ngưỡng chịu mặn</span>
              </span>
              <div className="font-heading font-bold text-amber-700 text-sm sm:text-base">
                {crop.salinityTolerance}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs space-y-1">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                <span>Tiêu chuẩn canh tác</span>
              </span>
              <div className="font-heading font-bold text-emerald-800 text-sm sm:text-base">
                {crop.standards?.join(' / ') || 'VietGAP'}
              </div>
            </div>
          </div>

          {/* Botanical Introduction */}
          <div className="p-5 sm:p-6 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3">
            <h3 className="font-heading font-bold text-slate-900 text-base sm:text-lg">
              Giới thiệu nông học & quy trình chuẩn hóa
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              {crop.shortDescription}
            </p>
          </div>

          {/* Growing Conditions (Zone 2 — Only renders fields with valid verified data) */}
          {(crop.soilRequirements || crop.climateRequirements || crop.waterRequirements) && (
            <div className="space-y-4">
              <WorkspaceSectionHeader
                icon={<Layers className="w-5 h-5 text-emerald-700" />}
                title="Điều kiện sinh trưởng tại Nam Bộ"
                description="Các yêu cầu về thổ nhưỡng, khí hậu và quản lý nguồn nước từ tài liệu đã thẩm định"
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Soil Requirements */}
                {crop.soilRequirements && (
                  <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                        <Layers className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <h4 className="font-heading font-semibold text-slate-900 text-sm">
                        Yêu cầu thổ nhưỡng, pH đất &amp; chuẩn bị liếp/hố trồng
                      </h4>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {crop.soilRequirements}
                    </p>
                  </div>
                )}

                {/* Climate & Water Requirements */}
                {crop.climateRequirements && (
                  <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-sky-50 text-sky-800 border border-sky-200">
                        <Droplets className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <h4 className="font-heading font-semibold text-slate-900 text-sm">
                        Khí hậu, nguồn nước tưới &amp; phòng chống ngập lũ / xâm nhập mặn
                      </h4>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {crop.climateRequirements}
                    </p>
                  </div>
                )}

                {crop.waterRequirements && (
                  <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-2.5 md:col-span-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-sky-50 text-sky-800 border border-sky-200">
                        <Droplets className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <h4 className="font-heading font-semibold text-slate-900 text-sm">
                        Quản lý nước tưới
                      </h4>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {crop.waterRequirements}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Watering & Fertilizing Summary extracted from verified Growth Stages */}
          {wateringAndFertilizingTasks.length > 0 && (
            <div className="space-y-4">
              <WorkspaceSectionHeader
                icon={<Sprout className="w-5 h-5 text-emerald-700" />}
                title="Hướng dẫn tưới tiêu và phân bón theo giai đoạn"
                description="Tổng hợp từ các giai đoạn sinh trưởng đã được đối chiếu nguồn chuyên môn"
              />

              <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs">
                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                  {wateringAndFertilizingTasks.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold shrink-0 mt-0.5">
                        {item.stageName}
                      </span>
                      <span className="leading-relaxed">{item.task}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* ZONE 3: GROWTH STAGES TIMELINE                                       */}
      {/* ==================================================================== */}
      {activeTab === 'stages' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <WorkspaceSectionHeader
            icon={<Calendar className="w-5 h-5 text-emerald-700" />}
            title="Chu kỳ sinh trưởng & kỹ thuật chăm sóc từng giai đoạn"
            description="Nhấp chọn từng giai đoạn để xem hướng dẫn chi tiết theo khuyến cáo SOFRI"
            count={`${crop.growthStages?.length || 0} giai đoạn`}
          />

          <GrowthStageTimeline
            stages={crop.growthStages || []}
            issueNameMap={issueNameMap}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* ZONE 4: COMMON ISSUES & SYMPTOMS                                     */}
      {/* ==================================================================== */}
      {activeTab === 'issues' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <WorkspaceSectionHeader
            icon={<AlertTriangle className="w-5 h-5 text-emerald-700" />}
            title="Sâu bệnh hại thường gặp & biện pháp phòng ngừa"
            description="Nhận diện sớm triệu chứng trên lá, bông, trái và áp dụng an toàn sinh học"
            count={`${crop.commonIssues?.length || 0} đối tượng`}
          />

          <CropIssuesViewer issues={crop.commonIssues || []} cropName={crop.commonName} />
        </div>
      )}

      {/* ==================================================================== */}
      {/* ZONE 5: SOURCE REFERENCES & CITATIONS                                */}
      {/* ==================================================================== */}
      {activeTab === 'sources' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <WorkspaceSectionHeader
            icon={<BookOpen className="w-5 h-5 text-emerald-700" />}
            title="Tài liệu tham chiếu nông học chính thống"
            description="Quy trình được thẩm định từ các viện nghiên cứu và trung tâm khuyến nông Nam Bộ"
            count={`${crop.sources?.length || 0} tài liệu`}
          />

          <KnowledgeSourceViewer sources={crop.sources || []} />
        </div>
      )}
    </div>
  )
}

export default CropDetailWorkspace
