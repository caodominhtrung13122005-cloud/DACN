import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  Droplets,
  Handshake,
  Layers,
  MapPin,
  MessageSquareText,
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

import { buildCleanFarmingAiPrompt } from '../../../data/farming/cropCatalog'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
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

  // Grounded pest & disease items aggregated strictly from verified growthStages[].sensitiveIssues (zero invented content)
  const stageDerivedIssues = useMemo(() => {
    const map = new Map<
      string,
      { name: string; stages: string[]; preventiveTasks: string[] }
    >()
    for (const stage of crop.growthStages || []) {
      for (const rawName of stage.sensitiveIssues || []) {
        const cleanName = rawName.trim()
        if (!cleanName) continue
        const key = cleanName.toLowerCase()
        const existing = map.get(key)
        const stageTasks = (stage.keyCareTasks || []).slice(0, 2)
        if (existing) {
          if (!existing.stages.includes(stage.name)) {
            existing.stages.push(stage.name)
          }
          for (const task of stageTasks) {
            if (!existing.preventiveTasks.includes(task) && existing.preventiveTasks.length < 3) {
              existing.preventiveTasks.push(task)
            }
          }
        } else {
          map.set(key, {
            name: cleanName,
            stages: [stage.name],
            preventiveTasks: [...stageTasks],
          })
        }
      }
    }
    return Array.from(map.values())
  }, [crop.growthStages])

  const totalIssuesCount =
    (crop.commonIssues?.length ?? 0) > 0
      ? crop.commonIssues!.length
      : stageDerivedIssues.length

  const { openChatWithPrompt } = useMekaAiChat()

  const handleAskMekaAi = (
    topic: 'planting_care' | 'pests_diseases',
    issueTitle?: string
  ) => {
    const prompt = issueTitle
      ? `Cách nhận biết và phòng ngừa an toàn "${issueTitle}" trên cây ${crop.commonName} tại Nam Bộ?`
      : buildCleanFarmingAiPrompt(crop.commonName, topic)
    openChatWithPrompt({
      cropName: crop.commonName,
      cropSlug: crop.slug,
      prompt,
    })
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
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/farming-tools?tool=condition&crop=${encodeURIComponent(crop.slug)}`}
              data-testid="crop-detail-open-tools-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CBEAD5] bg-[#F4FAF6] hover:bg-[#E6F6EC] text-[#063D2C] text-xs sm:text-sm font-semibold transition-colors"
            >
              <Sprout className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              <span>Công cụ nông vụ</span>
            </Link>
            <button
              type="button"
              onClick={() => handleAskMekaAi('planting_care')}
              data-testid="crop-detail-ask-ai-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#087F5B] hover:bg-[#063D2C] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <MessageSquareText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hỏi Meka AI</span>
            </button>
            {onBack && (
              <WorkspaceButton
                variant="secondary"
                size="sm"
                icon={<ArrowLeft className="w-4 h-4" />}
                onClick={onBack}
              >
                Quay lại danh mục
              </WorkspaceButton>
            )}
          </div>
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
            { id: 'issues', label: '3. Sâu bệnh hại Nam Bộ', icon: <AlertTriangle className="w-4 h-4" />, badge: totalIssuesCount },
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
              {crop.salinityToleranceNote && (
                <p className="text-[11px] text-slate-500 leading-snug pt-0.5">
                  {crop.salinityToleranceNote}
                </p>
              )}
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

              <div className="rounded-xl border border-[#DCEAE1] bg-[#F4FAF6] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <p className="text-xs sm:text-sm text-stone-700">
                  Có số đo độ mặn nước tưới hoặc pH đất tại vườn? Đối chiếu ngay với ngưỡng của {crop.commonName}.
                </p>
                <Link
                  to={`/farming-tools?tool=condition&crop=${encodeURIComponent(crop.slug)}`}
                  data-testid="crop-detail-tab1-condition-link"
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#E6F6EC] border border-[#CFE7D7] text-xs sm:text-sm font-semibold text-[#063D2C] shrink-0 transition-colors"
                >
                  <Droplets className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span>Kiểm tra đất &amp; nước tại vườn</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                </Link>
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
                    <li key={idx} className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-2.5">
                      <span className="w-fit px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold shrink-0 sm:mt-0.5">
                        {item.stageName}
                      </span>
                      <span className="leading-relaxed">{item.task}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Ecosystem links specific to Tab 1 (Map & Output Support — zero Meka AI duplicate) */}
          {!isDemoMode && !crop.isDemo && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Link
                to={`/map?crop_id=${encodeURIComponent(crop.id)}`}
                data-testid="crop-detail-tab1-map-link"
                className="min-h-[48px] rounded-xl border border-[#DCEAE1] bg-white hover:border-[#087F5B]/50 hover:bg-[#F7FCF9] px-4 py-3 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-semibold text-[#063D2C] truncate">
                    Xem vùng trồng {crop.commonName} trên Bản đồ
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              </Link>

              <Link
                to={`/output-support?crop_id=${encodeURIComponent(crop.id)}&category=${encodeURIComponent(crop.categoryKey)}`}
                data-testid="crop-detail-tab1-output-link"
                className="min-h-[48px] rounded-xl border border-[#DCEAE1] bg-white hover:border-[#087F5B]/50 hover:bg-[#F7FCF9] px-4 py-3 flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Handshake className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-semibold text-[#063D2C] truncate">
                    Xem nhu cầu đầu ra {crop.commonName}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
              </Link>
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
            description="Nhấp chọn từng giai đoạn để xem hướng dẫn chăm sóc từ tài liệu đã thẩm định"
            count={`${crop.growthStages?.length || 0} giai đoạn`}
          />

          <GrowthStageTimeline
            stages={crop.growthStages || []}
            issueNameMap={issueNameMap}
          />

          <div className="rounded-xl border border-[#DCEAE1] bg-[#F4FAF6] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs sm:text-sm text-stone-700">
              Áp dụng các mốc sinh trưởng của {crop.commonName} vào kế hoạch canh tác và lịch nhắc việc tại vườn.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to={`/farming-tools?tool=season&crop=${encodeURIComponent(crop.slug)}`}
                data-testid="crop-detail-tab2-season-link"
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#13794B] hover:bg-[#0E623C] text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Lập lịch mùa vụ</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                to={`/farming-tools?tool=design&crop=${encodeURIComponent(crop.slug)}`}
                data-testid="crop-detail-tab2-design-link"
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#E6F6EC] border border-[#CFE7D7] text-[#063D2C] text-xs sm:text-sm font-semibold transition-colors"
              >
                <Sprout className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span>{crop.slug === 'lua-nuoc' ? 'Tính lượng lúa giống' : 'Tính số cây cần trồng'}</span>
              </Link>
            </div>
          </div>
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
            description="Tổng hợp các đối tượng nhạy cảm theo giai đoạn sinh trưởng từ tài liệu đã thẩm định (không kê đơn thuốc BVTV thương mại)"
            count={`${totalIssuesCount} đối tượng`}
          />

          {(crop.commonIssues?.length ?? 0) > 0 ? (
            <CropIssuesViewer issues={crop.commonIssues || []} cropName={crop.commonName} />
          ) : stageDerivedIssues.length > 0 ? (
            <div className="space-y-4" data-testid="stage-derived-issues-grid">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stageDerivedIssues.map((issue) => (
                  <div
                    key={issue.name}
                    className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs flex flex-col justify-between gap-4 hover:border-emerald-300 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Đối tượng cần theo dõi</span>
                        </span>
                        <h4 className="font-heading font-bold text-slate-900 text-base leading-snug">
                          {issue.name}
                        </h4>
                      </div>

                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-slate-700 block">
                          Giai đoạn dễ xuất hiện:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {issue.stages.map((st) => (
                            <span
                              key={st}
                              className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-medium"
                            >
                              {st}
                            </span>
                          ))}
                        </div>
                      </div>

                      {issue.preventiveTasks.length > 0 && (
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5 text-xs text-slate-700">
                          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                            <span>Biện pháp chăm sóc &amp; phòng ngừa liên quan (từ quy trình):</span>
                          </span>
                          <ul className="space-y-1 pl-1">
                            {issue.preventiveTasks.map((task, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                                <span className="text-emerald-700 font-bold">•</span>
                                <span>{task}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Tham khảo thêm chẩn đoán &amp; IPM
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAskMekaAi('pests_diseases', issue.name)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] cursor-pointer"
                      >
                        <span>Hỏi Meka AI</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="text-xs text-slate-600 leading-relaxed bg-white border border-stone-200/80 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <p>
                  Lưu ý an toàn nông học: Danh sách trên tổng hợp từ các giai đoạn nhạy cảm trong tài liệu quy trình đã thẩm định (mục <strong>4. Nguồn thẩm định</strong>). MEKAGREEN không kê đơn thuốc BVTV thương mại; khi dịch hại vượt ngưỡng, nhà vườn cần tham khảo cán bộ bảo vệ thực vật địa phương.
                </p>
                <Link
                  to={`/farming-tools?tool=condition&crop=${encodeURIComponent(crop.slug)}`}
                  data-testid="crop-detail-tab3-condition-link"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#087F5B] hover:text-[#063D2C] shrink-0"
                >
                  <span>Kiểm tra mặn/pH vườn</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ) : (
            <CropIssuesViewer issues={[]} cropName={crop.commonName} />
          )}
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
