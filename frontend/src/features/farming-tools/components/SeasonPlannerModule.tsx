import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BellPlus,
  CalendarDays,
  ChevronDown,
  HelpCircle,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useToast } from '../../../components/ui'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { ApiPublicCrop } from '../../farming/types/apiContract'
import { farmerPortalService } from '../../../services/api/farmerPortalService'
import type { PublicCropDetailApiResponse } from '../../../services/api/cropLibraryService'
import type { FarmerReminderType } from '../../../types/farmerPortal'
import type { ProductionArea } from '../../../types/productionArea'
import {
  CUSTOM_CROP_SLUG,
  addCustomSeasonTask,
  buildVerifiedSeasonPlan,
  formatIsoToViDate,
  getSelectedReminderItems,
  getSupportedCycleModes,
  removeCustomSeasonTask,
  toggleReminderItem,
  updateMilestoneDateOverride,
  type ReminderChecklistItem,
  type SeasonCycleMode,
} from '../calculators'
import {
  buildWorkspaceMekaAiPrompt,
  type DerivedWorkspaceOverview,
  type FarmingToolsWorkspaceState,
  type WorkspaceSeasonDraft,
} from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import { CrossToolConditionNotice } from './CrossToolConditionNotice'
import {
  ECOSYSTEM_PHOTOS,
  buildCropLibraryUrl,
  buildMapFilterUrl,
  buildOutputSupportUrl,
  getCropPhotoAsset,
  getSingleHarvestMonth,
} from '../ecosystemLinks'
import {
  ToolEcosystemSection,
  type EcosystemCardDescriptor,
} from './ToolEcosystemSection'

const CYCLE_MODE_LABELS: Record<SeasonCycleMode, string> = {
  orchard_flower: 'Đang ra hoa / đậu trái',
  orchard_full: 'Vừa thu hoạch xong / chăm sóc vụ mới',
  short_cycle: 'Mới gieo sạ / xuống giống',
}

interface SeasonPlannerModuleProps {
  workspace: FarmingToolsWorkspaceState
  overview: DerivedWorkspaceOverview
  selectedPublishedCrop: ApiPublicCrop | null
  selectedCropDetail: PublicCropDetailApiResponse | null
  isLoadingStages: boolean
  onOpenCropPicker: () => void
  onNavigateTool: (tool: FarmingToolKey) => void
  onUpdateSeasonDraft: (patch: Partial<WorkspaceSeasonDraft>) => void
  isFarmer: boolean
  isBuyer: boolean
  farmerAreas: ProductionArea[]
  selectedFarmerAreaId: string
  onSelectFarmerAreaId: (areaId: string) => void
}

export function SeasonPlannerModule({
  workspace,
  overview,
  selectedPublishedCrop,
  selectedCropDetail,
  isLoadingStages,
  onOpenCropPicker,
  onNavigateTool,
  onUpdateSeasonDraft,
  isFarmer,
  isBuyer,
  farmerAreas,
  selectedFarmerAreaId,
  onSelectFarmerAreaId,
}: SeasonPlannerModuleProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const { openChatWithPrompt } = useMekaAiChat()

  const effectiveSlug = workspace.hasVerifiedProfile
    ? workspace.publishedCropSlug
    : CUSTOM_CROP_SLUG

  const supportedModes = useMemo(() => getSupportedCycleModes(effectiveSlug), [effectiveSlug])

  const {
    cycleMode,
    startDateIso,
    expectedHarvestStartIso,
    expectedHarvestEndIso,
    customDateOverrides,
    customTasks,
    selectedReminderKeys,
  } = workspace.seasonDraft

  const [newTaskTitle, setNewTaskTitle] = useState<string>('')
  const [newTaskDateIso, setNewTaskDateIso] = useState<string>('')
  const [savingReminders, setSavingReminders] = useState(false)
  const [isGuideOpen, setIsGuideOpen] = useState(false)

  const effectiveCycleMode =
    cycleMode && supportedModes.includes(cycleMode) ? cycleMode : supportedModes[0]

  const handleAskMekaAi = () => {
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      productionAreaId: selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null,
      prompt: buildWorkspaceMekaAiPrompt(workspace, 'season'),
    })
  }

  useEffect(() => {
    if (!isGuideOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsGuideOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isGuideOpen])

  const verifiedPlan = useMemo(
    () =>
      buildVerifiedSeasonPlan({
        cropSlug: effectiveSlug,
        cycleMode: effectiveCycleMode,
        startDateIso,
        expectedHarvestStartIso: expectedHarvestStartIso || null,
        expectedHarvestEndIso: expectedHarvestEndIso || null,
        stages: selectedCropDetail?.growth_stages ?? [],
        customDateOverrides,
        customTasks,
      }),
    [
      effectiveSlug,
      effectiveCycleMode,
      startDateIso,
      expectedHarvestStartIso,
      expectedHarvestEndIso,
      selectedCropDetail,
      customDateOverrides,
      customTasks,
    ]
  )

  const checklistItems = useMemo<ReminderChecklistItem[]>(() => {
    const items: ReminderChecklistItem[] = []
    for (const m of verifiedPlan.milestones) {
      items.push({
        key: m.key,
        title: `${workspace.cropName}: ${m.stageName}`,
        dueDateIso: m.dateIso,
        reminderType: 'OTHER',
        note: m.keyCareTasks.slice(0, 2).join('; ') || m.durationNote,
      })
    }
    if (verifiedPlan.expectedHarvestStartIso) {
      items.push({
        key: 'harvest',
        title: `Dự kiến bắt đầu thu hoạch — ${workspace.cropName}`,
        dueDateIso: verifiedPlan.expectedHarvestStartIso,
        reminderType: 'HARVEST',
        note: verifiedPlan.expectedHarvestEndIso
          ? `Khung thu hoạch dự kiến: ${formatIsoToViDate(verifiedPlan.expectedHarvestStartIso)} – ${formatIsoToViDate(verifiedPlan.expectedHarvestEndIso)}.`
          : `Dự kiến thu hoạch từ ${formatIsoToViDate(verifiedPlan.expectedHarvestStartIso)}.`,
      })
    }
    return items
  }, [verifiedPlan, workspace.cropName])

  const reminderSelection = useMemo(
    () => getSelectedReminderItems(selectedReminderKeys, checklistItems),
    [selectedReminderKeys, checklistItems]
  )

  const handleToggleReminder = (key: string) => {
    onUpdateSeasonDraft({
      selectedReminderKeys: toggleReminderItem(selectedReminderKeys, key, checklistItems),
    })
  }

  const handleAddCustomTask = () => {
    if (!newTaskTitle.trim()) return
    onUpdateSeasonDraft({
      customTasks: addCustomSeasonTask(customTasks, newTaskTitle, newTaskDateIso),
    })
    setNewTaskTitle('')
    setNewTaskDateIso('')
  }

  const handleSaveReminders = async () => {
    if (!isFarmer) return
    if (verifiedPlan.status === 'invalid_input') {
      toast.warning('Vui lòng sửa lỗi ngày trước khi lưu lịch nhắc.')
      return
    }
    if (reminderSelection.readyItems.length === 0) {
      toast.warning('Hãy chọn ít nhất 1 mốc đã có ngày cụ thể để lưu nhắc việc.')
      return
    }

    setSavingReminders(true)
    try {
      const areaId = selectedFarmerAreaId ? Number(selectedFarmerAreaId) : null
      let createdCount = 0
      let deduplicatedCount = 0
      for (const item of reminderSelection.readyItems) {
        if (!item.dueDateIso) continue
        const res = await farmerPortalService.createReminder({
          title: item.title.slice(0, 148),
          due_date: item.dueDateIso,
          reminder_type: item.reminderType as FarmerReminderType,
          note: item.note || 'Nhắc việc từ Công cụ lập lịch mùa vụ MEKAGREEN.',
          production_area_id: areaId,
        })
        if (res.deduplicated) {
          deduplicatedCount += 1
        } else {
          createdCount += 1
        }
      }

      if (createdCount > 0 && deduplicatedCount === 0) {
        toast.success(`Đã lưu ${createdCount} nhắc việc mới vào Cổng Nông dân.`)
      } else if (createdCount > 0 && deduplicatedCount > 0) {
        toast.success(
          `Đã lưu ${createdCount} nhắc việc mới (${deduplicatedCount} nhắc việc đã có sẵn trong lịch).`
        )
      } else if (deduplicatedCount > 0) {
        toast.info(
          deduplicatedCount === 1
            ? 'Nhắc việc này đã có sẵn trong lịch Cổng Nông dân.'
            : `Tất cả ${deduplicatedCount} nhắc việc đã có sẵn trong lịch Cổng Nông dân.`
        )
      }
    } catch {
      toast.error('Không thể lưu nhắc việc lúc này. Vui lòng thử lại.')
    } finally {
      setSavingReminders(false)
    }
  }

  const handleCreateFarmerSeason = () => {
    if (!isFarmer || verifiedPlan.status !== 'ready') return
    const params = new URLSearchParams({
      prefill_source: 'farming-tools',
      crop_name: workspace.cropName,
      start_date: verifiedPlan.startDateIso,
    })
    if (verifiedPlan.expectedHarvestStartIso) {
      params.set('harvest_start', verifiedPlan.expectedHarvestStartIso)
    }
    if (verifiedPlan.expectedHarvestEndIso) {
      params.set('harvest_end', verifiedPlan.expectedHarvestEndIso)
    }
    if (selectedCropDetail?.id) {
      params.set('crop_id', String(selectedCropDetail.id))
    }
    if (selectedFarmerAreaId) {
      params.set('area_id', selectedFarmerAreaId)
    }
    navigate(`/farmer/seasons?${params.toString()}`)
  }

  const hasDateErrors = Object.keys(verifiedPlan.dateErrors).length > 0

  return (
    <div className="space-y-5">
      {/* Title Row + "? Hướng dẫn" */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading font-extrabold text-[26px] sm:text-[30px] text-[#063D2C] leading-tight tracking-tight">
            Lập lịch mùa vụ
          </h1>
          <p className="text-[15px] text-[#64748B] mt-1">
            Chọn giai đoạn và tự lên ngày chăm sóc.
          </p>
        </div>

        <button
          type="button"
          id="open-season-guide-btn"
          onClick={() => setIsGuideOpen(true)}
          className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#DCEAE1] bg-white hover:bg-[#F4FAF6] text-[#334155] text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
          <span>Hướng dẫn</span>
        </button>
      </div>

      {/* Cross-tool Soil & Water Alert (non-blocking) */}
      <CrossToolConditionNotice
        notice={overview.condition}
        onGoToCondition={() => onNavigateTool('condition')}
        onAskMekaAi={handleAskMekaAi}
      />

      {/* 2 Side-by-Side Clean White Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT CARD: Season Inputs */}
        <section
          aria-label="Nhập thông tin mùa vụ"
          className="lg:col-span-5 bg-white border border-[#E2ECE6] rounded-2xl p-5 sm:p-6 space-y-4"
        >
          {/* 0. Owned Farmer Area Selector (P3-04 — Farmer only; never overwrites user-entered crop/dates) */}
          {isFarmer && farmerAreas.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="season-farmer-area"
                className="flex items-center gap-1.5 text-sm font-semibold text-[#14532D]"
              >
                <MapPin className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>Áp dụng cho vùng trồng (tuỳ chọn)</span>
              </label>
              <select
                id="season-farmer-area"
                value={selectedFarmerAreaId}
                onChange={(e) => onSelectFarmerAreaId(e.target.value)}
                className="w-full h-11 px-3 text-sm font-medium bg-[#FAFCFB] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#15803D]"
              >
                <option value="">-- Không gắn vùng trồng --</option>
                {farmerAreas.map((area) => (
                  <option key={area.id} value={String(area.id)}>
                    {area.name} ({area.area_value} {area.area_unit})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 1. Crop Selector */}
          <div className="space-y-1.5">
            <span className="block text-sm font-semibold text-[#334155]">Cây trồng</span>
            <button
              type="button"
              id="season-crop-picker-btn"
              onClick={onOpenCropPicker}
              className="w-full h-12 px-3.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#166534] flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="font-bold text-base text-[#0F172A] truncate">
                {workspace.cropName}
              </span>
              <span className="text-sm font-medium text-[#475569] inline-flex items-center gap-1 shrink-0">
                <span>Đổi cây</span>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </span>
            </button>
          </div>

          {/* 2. Cycle Mode (Filtered strictly by getSupportedCycleModes) */}
          <div className="space-y-1.5">
            <label htmlFor="cycle-mode" className="block text-sm font-semibold text-[#334155]">
              Cây đang ở giai đoạn nào?
            </label>
            <select
              id="cycle-mode"
              value={effectiveCycleMode}
              onChange={(e) =>
                onUpdateSeasonDraft({ cycleMode: e.target.value as SeasonCycleMode })
              }
              className="w-full h-12 px-3 text-[15px] font-medium bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#15803D]"
            >
              {supportedModes.map((modeKey) => (
                <option key={modeKey} value={modeKey}>
                  {CYCLE_MODE_LABELS[modeKey]}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Start Date (Vietnamese DD/MM/YYYY display + native picker) */}
          <div className="space-y-1.5">
            <label htmlFor="plan-start-date" className="block text-sm font-semibold text-[#334155]">
              Ngày bắt đầu
            </label>
            <div className="relative">
              <input
                type="text"
                readOnly
                value={startDateIso ? formatIsoToViDate(startDateIso) : ''}
                placeholder="DD/MM/YYYY"
                className={`w-full h-12 px-3.5 pr-10 text-base font-semibold bg-white border rounded-lg text-[#0F172A] tabular-nums pointer-events-none ${
                  verifiedPlan.dateErrors.startDate ? 'border-[#DC2626]' : 'border-[#CBD5E1]'
                }`}
              />
              <CalendarDays
                className="w-4 h-4 text-[#64748B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="plan-start-date"
                type="date"
                value={startDateIso}
                onChange={(e) => onUpdateSeasonDraft({ startDateIso: e.target.value })}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              />
            </div>
            {verifiedPlan.dateErrors.startDate && (
              <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
                {verifiedPlan.dateErrors.startDate}
              </p>
            )}
          </div>

          {/* 4. Expected Harvest Start & End Dates (Optional, strictly validated!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <label htmlFor="harvest-start-date" className="block text-sm font-semibold text-[#334155]">
                  Bắt đầu thu hoạch
                </label>
                {expectedHarvestStartIso && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSeasonDraft({
                        expectedHarvestStartIso: '',
                        expectedHarvestEndIso: '',
                      })
                    }}
                    className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    Xóa
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={
                    expectedHarvestStartIso
                      ? formatIsoToViDate(expectedHarvestStartIso)
                      : verifiedPlan.expectedHarvestStartIso && verifiedPlan.harvestTimingBasis === 'verified_source'
                        ? formatIsoToViDate(verifiedPlan.expectedHarvestStartIso)
                        : ''
                  }
                  placeholder="Tự chọn (nếu biết)"
                  className={`w-full h-12 px-3 pr-9 text-sm font-semibold bg-white border rounded-lg text-[#0F172A] tabular-nums pointer-events-none ${
                    verifiedPlan.dateErrors.expectedHarvestStart ? 'border-[#DC2626]' : 'border-[#CBD5E1]'
                  }`}
                />
                <CalendarDays
                  className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="harvest-start-date"
                  type="date"
                  value={expectedHarvestStartIso}
                  onChange={(e) =>
                    onUpdateSeasonDraft({ expectedHarvestStartIso: e.target.value })
                  }
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="harvest-end-date" className="block text-sm font-semibold text-[#334155]">
                Kết thúc thu hoạch
              </label>
              <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={
                    expectedHarvestEndIso
                      ? formatIsoToViDate(expectedHarvestEndIso)
                      : verifiedPlan.expectedHarvestEndIso && verifiedPlan.harvestTimingBasis === 'verified_source'
                        ? formatIsoToViDate(verifiedPlan.expectedHarvestEndIso)
                        : ''
                  }
                  placeholder="Tự chọn (nếu biết)"
                  className={`w-full h-12 px-3 pr-9 text-sm font-semibold bg-white border rounded-lg text-[#0F172A] tabular-nums pointer-events-none ${
                    verifiedPlan.dateErrors.expectedHarvestEnd ? 'border-[#DC2626]' : 'border-[#CBD5E1]'
                  }`}
                />
                <CalendarDays
                  className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="harvest-end-date"
                  type="date"
                  value={expectedHarvestEndIso}
                  onChange={(e) => onUpdateSeasonDraft({ expectedHarvestEndIso: e.target.value })}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                />
              </div>
            </div>
          </div>

          {(verifiedPlan.dateErrors.expectedHarvestStart || verifiedPlan.dateErrors.expectedHarvestEnd) && (
            <p role="alert" className="text-sm font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FCA5A5] rounded-lg px-3 py-2">
              {verifiedPlan.dateErrors.expectedHarvestStart || verifiedPlan.dateErrors.expectedHarvestEnd}
            </p>
          )}

          {/* Custom Task Creator (for the 42 reference crops without MySQL stages) */}
          {verifiedPlan.isCustomCrop && (
            <div className="pt-3 border-t border-[#E6EFE9] space-y-2.5">
              <div className="text-sm font-semibold text-[#334155]">Thêm mốc chăm sóc riêng</div>
              <input
                id="custom-task-title"
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="VD: Bón phân đợt 1, tỉa cành..."
                className="w-full h-11 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#15803D]"
              />
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    readOnly
                    value={newTaskDateIso ? formatIsoToViDate(newTaskDateIso) : ''}
                    placeholder="Chọn ngày (DD/MM/YYYY)"
                    className="w-full h-11 px-3 text-sm bg-white border border-[#CBD5E1] rounded-lg tabular-nums pointer-events-none"
                  />
                  <input
                    id="custom-task-date"
                    type="date"
                    aria-label="Ngày của mốc chăm sóc mới"
                    value={newTaskDateIso}
                    onChange={(e) => setNewTaskDateIso(e.target.value)}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </div>
                <button
                  id="add-custom-task-btn"
                  type="button"
                  onClick={handleAddCustomTask}
                  className="h-11 px-3.5 rounded-lg border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] text-[#14532D] text-sm font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Thêm</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              document
                .getElementById('season-result-card')
                ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            }
            className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-semibold transition-colors cursor-pointer"
          >
            Xem lịch chăm sóc
          </button>
        </section>

        {/* RIGHT CARD: Verified Grounded Timeline */}
        <section
          id="season-result-card"
          aria-label="Lịch chăm sóc mùa vụ"
          className="lg:col-span-7 bg-white border border-[#E2ECE6] rounded-2xl p-5 sm:p-6 space-y-5"
        >
          {/* Compact Planned Orchard Context Strip (clearly labeled as estimated / unsaved plan) */}
          <div
            data-testid="season-garden-context-strip"
            className="rounded-xl bg-[#F5FAF7] border border-[#DCEAE1] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-[#063D2C] flex flex-wrap items-center gap-1.5">
                <span>
                  {workspace.activeAreaName
                    ? `Vườn: ${workspace.activeAreaName}`
                    : `Kế hoạch dự kiến: ${workspace.cropName}`}
                </span>
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#CFE7D7] text-[#475569]">
                  Ước tính dự kiến · chưa lưu mùa vụ
                </span>
              </div>
              <div className="text-[#475569]">
                Đất &amp; nước: {overview.condition.shortLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTool('condition')}
              className="font-semibold text-[#087F5B] hover:underline shrink-0 cursor-pointer"
            >
              Kiểm tra đất &amp; nước →
            </button>
          </div>

          <div className="space-y-1">
            <div className="text-sm font-medium text-[#475569]">Lịch dự kiến của bạn</div>
            {hasDateErrors ? (
              <h2 className="font-heading font-extrabold text-xl text-[#B91C1C]">
                Ngày chưa hợp lệ — vui lòng kiểm tra lại
              </h2>
            ) : verifiedPlan.expectedHarvestStartIso ? (
              <h2 className="font-heading font-extrabold text-2xl sm:text-[26px] text-[#166534] tabular-nums">
                {formatIsoToViDate(verifiedPlan.expectedHarvestStartIso)}
                {verifiedPlan.expectedHarvestEndIso &&
                verifiedPlan.expectedHarvestEndIso !== verifiedPlan.expectedHarvestStartIso
                  ? ` – ${formatIsoToViDate(verifiedPlan.expectedHarvestEndIso)}`
                  : ''}
              </h2>
            ) : (
              <h2 className="font-heading font-extrabold text-2xl text-[#166534]">
                Chưa chọn ngày thu hoạch
              </h2>
            )}
            <p className="text-xs text-[#64748B] leading-relaxed">{verifiedPlan.cycleNote}</p>
          </div>

          {isLoadingStages ? (
            <div className="space-y-3 py-2" aria-label={`Đang tải giai đoạn của ${workspace.cropName}`}>
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-11 rounded-lg bg-[#F1F5F3] animate-pulse border border-[#E6EFE9]"
                />
              ))}
            </div>
          ) : (
            <ol className="space-y-4 pl-2 border-l-2 border-[#E2ECE6] ml-2">
              {/* Start Anchor */}
              <li className="relative pl-5">
                <span className="absolute -left-[9px] top-1.5 w-3.5 h-3.5 rounded-full bg-[#166534] border-2 border-white" />
                <div className="text-[15px] font-bold text-[#0F172A]">
                  Bắt đầu: {CYCLE_MODE_LABELS[verifiedPlan.cycleMode]}
                </div>
                <div className="text-sm text-[#64748B] tabular-nums">
                  {startDateIso ? formatIsoToViDate(startDateIso) : 'Chưa chọn'}
                </div>
              </li>

              {/* Grounded Growth Stages / Custom Tasks */}
              {verifiedPlan.milestones.map((m) => (
                <li key={m.key} className="relative pl-5">
                  <span
                    className={`absolute -left-[8px] top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                      m.dateIso ? 'bg-[#166534]' : 'bg-[#94A3B8]'
                    }`}
                  />
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {isFarmer && m.dateIso && (
                        <input
                          type="checkbox"
                          aria-label={`Chọn lưu nhắc việc ${m.stageName}`}
                          checked={Boolean(selectedReminderKeys[m.key])}
                          onChange={() => handleToggleReminder(m.key)}
                          className="mt-1 w-4 h-4 accent-[#166534] cursor-pointer shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-[#0F172A]">
                          {m.stageName}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5">{m.durationNote}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* Compact inline DD/MM/YYYY date editor for every stage */}
                      <div className="relative">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold tabular-nums ${
                            m.dateIso
                              ? 'bg-[#F4FAF6] border-[#CFE7D7] text-[#14532D]'
                              : 'bg-white border-[#CBD5E1] text-[#475569]'
                          }`}
                        >
                          <span>{m.dateIso ? formatIsoToViDate(m.dateIso) : 'Tự chọn ngày'}</span>
                          <CalendarDays className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                        </span>
                        <input
                          type="date"
                          aria-label={`Chọn ngày cho ${m.stageName}`}
                          value={m.dateIso ?? ''}
                          onChange={(e) =>
                            onUpdateSeasonDraft({
                              customDateOverrides: updateMilestoneDateOverride(
                                customDateOverrides,
                                m.key,
                                e.target.value
                              ),
                            })
                          }
                          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        />
                      </div>

                      {m.isCustomTask && (
                        <button
                          type="button"
                          aria-label={`Xóa ${m.stageName}`}
                          onClick={() =>
                            onUpdateSeasonDraft({
                              customTasks: removeCustomSeasonTask(customTasks, m.key),
                            })
                          }
                          className="p-1 text-[#94A3B8] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}

              {/* Expected Harvest Row */}
              <li className="relative pl-5">
                <span className="absolute -left-[9px] top-1.5 w-3.5 h-3.5 rounded-full bg-[#166534] border-2 border-white" />
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {isFarmer && verifiedPlan.expectedHarvestStartIso && (
                      <input
                        type="checkbox"
                        aria-label="Chọn lưu nhắc việc thu hoạch"
                        checked={Boolean(selectedReminderKeys.harvest)}
                        onChange={() => handleToggleReminder('harvest')}
                        className="mt-1 w-4 h-4 accent-[#166534] cursor-pointer shrink-0"
                      />
                    )}
                    <div>
                      <div className="text-[15px] font-bold text-[#14532D]">Dự kiến thu hoạch</div>
                      <div className="text-sm text-[#475569] tabular-nums">
                        {verifiedPlan.expectedHarvestStartIso
                          ? `${formatIsoToViDate(verifiedPlan.expectedHarvestStartIso)}${
                              verifiedPlan.expectedHarvestEndIso &&
                              verifiedPlan.expectedHarvestEndIso !== verifiedPlan.expectedHarvestStartIso
                                ? ` – ${formatIsoToViDate(verifiedPlan.expectedHarvestEndIso)}`
                                : ''
                            }`
                          : 'Chưa chọn ngày — nhập ở cột bên trái nếu đã ước tính'}
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            </ol>
          )}

          {/* Action Row */}
          <div className="pt-4 border-t border-[#E6EFE9] flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAF9] text-[#1E293B] text-sm font-semibold transition-colors cursor-pointer"
            >
              In lịch chăm sóc
            </button>

            {isFarmer && (
              <button
                type="button"
                disabled={savingReminders || hasDateErrors || reminderSelection.readyItems.length === 0}
                onClick={() => void handleSaveReminders()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:bg-[#94A3B8] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <BellPlus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {savingReminders
                    ? 'Đang lưu...'
                    : `Lưu nhắc việc (${reminderSelection.readyItems.length})`}
                </span>
              </button>
            )}

            {isBuyer && (
              <span className="text-xs text-[#64748B]">
                Lưu nhắc việc chỉ áp dụng cho tài khoản Nông dân.
              </span>
            )}
          </div>
        </section>
      </div>

      {/* Quiet Bottom Cross-Links (with right clearance so floating Meka AI button never covers links) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:pr-44 2xl:pr-0 text-[15px] font-semibold text-[#14532D]">
        <button
          type="button"
          onClick={() => onNavigateTool('condition')}
          className="hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kiểm tra đất &amp; nước</span>
        </button>

        <button
          type="button"
          id="ask-meka-season-btn"
          onClick={handleAskMekaAi}
          className="hover:underline inline-flex items-center gap-1.5 text-[#087F5B] cursor-pointer"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Hỏi Meka AI</span>
        </button>

        {isFarmer ? (
          <button
            type="button"
            disabled={hasDateErrors}
            onClick={handleCreateFarmerSeason}
            className="hover:underline disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Lưu vào Cổng Nông dân</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : isBuyer ? (
          <Link
            to={buildOutputSupportUrl(
              workspace,
              selectedPublishedCrop,
              getSingleHarvestMonth(
                verifiedPlan.expectedHarvestStartIso,
                verifiedPlan.expectedHarvestEndIso
              )
            )}
            className="hover:underline inline-flex items-center gap-1"
          >
            <span>Xem Hỗ trợ đầu ra</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        ) : (
          <Link to="/login" className="hover:underline inline-flex items-center gap-1">
            <span>Lưu vào Cổng Nông dân</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* Real-Photo Lower Ecosystem Band ("Tiếp tục với [Tên cây]") */}
      {(() => {
        const harvestSpan = getSingleHarvestMonth(
          verifiedPlan.expectedHarvestStartIso,
          verifiedPlan.expectedHarvestEndIso
        )
        const harvestNote = harvestSpan.spansMultiple
          ? `Thu hoạch trải dài qua nhiều tháng (${harvestSpan.startMonth} – ${harvestSpan.endMonth}) — chỉ lọc theo cây trồng, không tự cắt về 1 tháng.`
          : harvestSpan.singleMonth
            ? `Tự động đính kèm tháng thu hoạch dự kiến ${harvestSpan.singleMonth}.`
            : undefined

        const seasonSummary = verifiedPlan.expectedHarvestStartIso
          ? `${workspace.cropName} · ${formatIsoToViDate(verifiedPlan.expectedHarvestStartIso)}${
              verifiedPlan.expectedHarvestEndIso &&
              verifiedPlan.expectedHarvestEndIso !== verifiedPlan.expectedHarvestStartIso
                ? ` – ${formatIsoToViDate(verifiedPlan.expectedHarvestEndIso)}`
                : ''
            }`
          : `${workspace.cropName} · Chưa chọn ngày thu hoạch`

        const cards: EcosystemCardDescriptor[] = [
          {
            key: 'season-stages-guide',
            imageSrc: getCropPhotoAsset(
              workspace.catalogCropSlug,
              workspace.cropName,
              workspace.publishedCropSlug
            ).src,
            imageAlt: getCropPhotoAsset(
              workspace.catalogCropSlug,
              workspace.cropName,
              workspace.publishedCropSlug
            ).alt,
            title: 'Quy trình từng giai đoạn',
            description: workspace.hasVerifiedProfile
              ? `Đọc chi tiết công việc chăm sóc và sâu bệnh nhạy cảm ở từng giai đoạn của ${workspace.cropName}.`
              : `${workspace.cropName} là cây tham chiếu — tra cứu quy trình nhóm cây tương đương trong Thư viện.`,
            ctaLabel: workspace.hasVerifiedProfile
              ? 'Xem các giai đoạn'
              : 'Mở Thư viện cây trồng',
            to: buildCropLibraryUrl(workspace, 'stages'),
          },
          {
            key: 'season-output-support',
            imageSrc: ECOSYSTEM_PHOTOS.outputHandshake,
            imageAlt: 'Kết nối đầu ra nông sản giữa nhà vườn và đơn vị thu mua Nam Bộ',
            title: 'Chuẩn bị đầu ra mùa vụ',
            description: `Theo dõi nhu cầu thu mua cho ${workspace.cropName} để chủ động đăng tin nguồn cung trước thu hoạch 15–30 ngày.`,
            note: harvestNote,
            ctaLabel: 'Xem Hỗ trợ đầu ra',
            to: buildOutputSupportUrl(workspace, selectedPublishedCrop, harvestSpan),
          },
          {
            key: 'season-map-supply',
            imageSrc: ECOSYSTEM_PHOTOS.mapLandscape,
            imageAlt: 'Bản đồ nguồn cung nông nghiệp Nam Bộ',
            title: 'Nguồn cung cùng mùa trên Bản đồ',
            description: `Tham khảo vùng trồng và nguồn cung công bố của ${workspace.cropName} tại 8 tỉnh/thành Nam Bộ.`,
            note: harvestNote,
            ctaLabel: 'Xem trên Bản đồ',
            to: buildMapFilterUrl(workspace, selectedPublishedCrop, harvestSpan),
          },
        ]

        return (
          <ToolEcosystemSection
            tool="season"
            workspace={workspace}
            contextSummary={seasonSummary}
            cards={cards}
          />
        )
      })()}

      {/* On-Demand Guide Modal */}
      {isGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#063D2C]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsGuideOpen(false)
          }}
        >
          <div className="bg-white rounded-2xl border border-[#DCEAE1] shadow-2xl w-full max-w-lg p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6EFE9]">
              <h2 className="font-heading font-bold text-lg text-[#063D2C]">
                Hướng dẫn lập lịch mùa vụ
              </h2>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                aria-label="Đóng hướng dẫn"
                className="w-9 h-9 rounded-lg border border-[#DCEAE1] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <ul className="text-sm text-[#334155] space-y-2 list-disc pl-5 leading-relaxed">
              <li>
                Các giai đoạn chăm sóc được lấy từ quy trình kỹ thuật của cây trồng trong Thư viện
                MEKAGREEN và tự lọc theo giai đoạn bạn đang bắt đầu.
              </li>
              <li>
                Với các mốc phụ thuộc thời tiết hoặc sức cây, hệ thống không tự bịa ngày mà để bạn
                chạm trực tiếp vào ô <strong>Tự chọn ngày</strong> để lên lịch theo thực tế vườn.
              </li>
              <li>
                Ngày thu hoạch phải bằng hoặc sau ngày bắt đầu mùa vụ.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

export default SeasonPlannerModule
