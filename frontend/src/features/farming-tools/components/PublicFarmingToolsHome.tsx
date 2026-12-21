import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ImagePlus,
  Leaf,
  Lock,
  LogIn,
  MapPin,
  MessageSquareText,
  Sprout,
  Store,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { MEKA_AI_AVATAR_SRC } from '../../../components/meka-ai/MekaAiAvatar'
import { Skeleton } from '../../../components/ui'
import { CropCatalogIcon } from '../../farming/components/CropCatalogIcon'
import { useSouthernProvinces } from '../../farming/hooks/useSouthernProvinces'
import { normalizeVietnameseSearchText } from '../../farming/utils/southernVietnamGeo'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import {
  PEST_DIAGNOSIS_NOTE_MAX_LENGTH,
  buildPestDiagnosisPrompt,
  createInitialPestDiagnosisContext,
  getCropDiagnosisProfile,
  toggleSymptomSelection,
  type PestDiagnosisContextState,
  type PestSymptomId,
  type PlantPartId,
} from '../../meka-ai/pestDiagnosisPrompt'
import {
  encodeCropImageToDataUrl,
  extractImageFileFromClipboardData,
  resolvePastedImageName,
} from '../../../services/api/aiAssistantService'
import type { ApiBuyerDemand, ApiPublicCrop } from '../../farming/types/apiContract'
import type { User } from '../../../types/auth'
import { formatIsoToViDate } from '../calculators'
import {
  findUnifiedCropBySlug,
  type UnifiedCropDirectoryItem,
} from '../cropDirectoryBridge'
import { formatReferencePriceDisplay } from '../dashboardHelpers'
import {
  ECOSYSTEM_PHOTOS,
  buildCropLibraryUrl,
  buildMapFilterUrl,
  buildOutputSupportUrl,
  getCropPhotoAsset,
} from '../ecosystemLinks'
import {
  CANONICAL_SOUTHERN_PROVINCES,
  readPersistedWeatherLocation,
  resolveCanonicalProvinceFromLegacyInput,
  writePersistedWeatherLocation,
  type SelectedWeatherLocation,
} from '../openMeteoWeatherService'
import type {
  DerivedWorkspaceOverview,
  FarmingToolsWorkspaceState,
  WorkspaceStatusTone,
} from '../workspaceState'
import type { FarmingToolKey } from './FarmingToolsBanner'
import {
  FarmingToolIllustration,
  MarketEmptyBasketIllustration,
  type FarmingToolIllustrationKind,
} from './FarmingToolIllustrations'
import { QuickCalculatorDialog, type PublicQuickToolId } from './QuickCalculatorDialog'
import { WeatherForecastSection } from './WeatherForecastSection'

interface PublicFarmingToolsHomeProps {
  user: User | null
  isAuthenticated: boolean
  cropDirectory: ReadonlyArray<UnifiedCropDirectoryItem>
  workspace: FarmingToolsWorkspaceState
  workspaceOverview: DerivedWorkspaceOverview
  selectedPublishedCrop: ApiPublicCrop | null
  farmerDemands: ApiBuyerDemand[]
  farmerDemandsLoading: boolean
  farmerDemandsError: boolean
  onSelectTool: (tool: FarmingToolKey) => void
  onSelectCropOnHub: (crop: UnifiedCropDirectoryItem) => void
  onOpenCropPicker: () => void
}

/** Curated 6 popular Southern crops with dedicated real orchard photography (includes Thanh long). */
const V6_HERO_QUICK_SLUGS = [
  'buoi',
  'sau-rieng',
  'xoai',
  'thanh-long',
  'dua-xiem',
  'lua-nuoc',
] as const

interface ToolCardSpec {
  id: string
  title: string
  description: string
  ctaLabel: string
  surfaceTintClass: string
  hoverBorderClass: string
  ctaTextClass: string
  motifColorClass: string
  illustration: FarmingToolIllustrationKind
  action:
    | { kind: 'fullTool'; tool: FarmingToolKey }
    | { kind: 'dialog'; dialogTool: PublicQuickToolId }
    | { kind: 'market' }
}

const TOOL_CARDS: ReadonlyArray<ToolCardSpec> = [
  {
    id: 'soil-water',
    title: 'Kiểm tra đất và nước',
    description: 'Đối chiếu pH đất và độ mặn nước tưới theo ngưỡng cây.',
    ctaLabel: 'Kiểm tra ngay',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#F2FAF5]',
    hoverBorderClass: 'hover:border-[#087A43]',
    ctaTextClass: 'text-[#087A43]',
    motifColorClass: 'text-[#087A43]',
    illustration: 'soil',
    action: { kind: 'fullTool', tool: 'condition' },
  },
  {
    id: 'season-plan',
    title: 'Lịch mùa vụ',
    description: 'Lập mốc chăm sóc theo ngày trồng và giai đoạn cây.',
    ctaLabel: 'Tạo lịch mùa vụ',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#FFF9F2]',
    hoverBorderClass: 'hover:border-[#EA8A28]',
    ctaTextClass: 'text-[#C2410C]',
    motifColorClass: 'text-[#EA8A28]',
    illustration: 'season',
    action: { kind: 'fullTool', tool: 'season' },
  },
  {
    id: 'irrigation',
    title: 'Tính nước tưới',
    description: 'Tính tổng lượng nước và thời gian bơm theo số cây.',
    ctaLabel: 'Tính lượng nước',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#F2F8FE]',
    hoverBorderClass: 'hover:border-[#3182CE]',
    ctaTextClass: 'text-[#1D6FB8]',
    motifColorClass: 'text-[#3182CE]',
    illustration: 'water',
    action: { kind: 'dialog', dialogTool: 'irrigation' },
  },
  {
    id: 'fertilizer',
    title: 'Tính phân bón',
    description: 'Quy đổi định mức mỗi cây sang tổng kg và số bao.',
    ctaLabel: 'Tính lượng phân',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#F0FBF8]',
    hoverBorderClass: 'hover:border-[#089981]',
    ctaTextClass: 'text-[#087E6B]',
    motifColorClass: 'text-[#089981]',
    illustration: 'fertilizer',
    action: { kind: 'dialog', dialogTool: 'fertilizer' },
  },
  {
    id: 'harvest-yield',
    title: 'Dự tính thu hoạch',
    description: 'Ước tính tổng sản lượng theo diện tích và năng suất.',
    ctaLabel: 'Tính sản lượng',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#FEFBF0]',
    hoverBorderClass: 'hover:border-[#D99A17]',
    ctaTextClass: 'text-[#B45309]',
    motifColorClass: 'text-[#D99A17]',
    illustration: 'harvest',
    action: { kind: 'dialog', dialogTool: 'harvest' },
  },
  {
    id: 'economics',
    title: 'Hiệu quả kinh tế',
    description: 'Ước tính doanh thu, lợi nhuận và giá bán hòa vốn.',
    ctaLabel: 'Tính lợi nhuận',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#F1FAF4]',
    hoverBorderClass: 'hover:border-[#064E3B]',
    ctaTextClass: 'text-[#064E3B]',
    motifColorClass: 'text-[#064E3B]',
    illustration: 'economics',
    action: { kind: 'dialog', dialogTool: 'economics' },
  },
  {
    id: 'unit-converter',
    title: 'Đổi đơn vị',
    description: 'Đổi ha, m², công (1.000 / 1.296 m²) và g, kg, tạ, tấn.',
    ctaLabel: 'Quy đổi nhanh',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#F7F4FF]',
    hoverBorderClass: 'hover:border-[#805AD5]',
    ctaTextClass: 'text-[#6B46C1]',
    motifColorClass: 'text-[#805AD5]',
    illustration: 'units',
    action: { kind: 'dialog', dialogTool: 'units' },
  },
  {
    id: 'market-prices',
    title: 'Giá thu mua',
    description: 'Tra cứu giá đề nghị và nhu cầu thu mua theo khu vực.',
    ctaLabel: 'Xem giá thu mua',
    surfaceTintClass: 'bg-gradient-to-br from-white via-white to-[#F3F5FF]',
    hoverBorderClass: 'hover:border-[#4338CA]',
    ctaTextClass: 'text-[#3730A3]',
    motifColorClass: 'text-[#4338CA]',
    illustration: 'market',
    action: { kind: 'market' },
  },
]

function getConditionBadgeClass(tone: WorkspaceStatusTone): string {
  if (tone === 'danger') return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
  if (tone === 'warning' || tone === 'recheck') {
    return 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
  }
  if (tone === 'safe') return 'bg-[#EAF7EF] text-[#087A43] border-[#BBF7D0]'
  return 'bg-[#F8FAFC] text-[#586B61] border-[#E1EBE4]'
}

function matchesCanonicalProvince(
  demand: ApiBuyerDemand,
  canonicalProvinceCode: string
): boolean {
  if (canonicalProvinceCode === 'ALL') return true
  const fromCode = resolveCanonicalProvinceFromLegacyInput(demand.province_code)
  if (fromCode && fromCode.code === canonicalProvinceCode) return true
  const fromName = resolveCanonicalProvinceFromLegacyInput(demand.province?.name)
  if (fromName && fromName.code === canonicalProvinceCode) return true
  return false
}

/**
 * V6 — Premium Agricultural Experience (`/farming-tools`):
 * - Compact Hero Banner (~280-300px) with dedicated crop photography (including real Dragon Fruit).
 * - Compact 3-Column Weather Widget (~200-220px) with exact day/night icons & Portal 2-tier Location Modal.
 * - 8 Distinctive Farming Tools with bespoke duotone SVG illustrations & organic motifs (~190-210px).
 * - Section 4 Meka AI FROZEN 100% BYTE-FOR-BYTE FROM V5.
 * - Compact Horizontal Market Empty State (~200-240px) & clean Farmer demand list.
 * - 4 Horizontal Quick Access Links (~120-140px).
 */
export function PublicFarmingToolsHome({
  user,
  isAuthenticated,
  cropDirectory,
  workspace,
  workspaceOverview,
  selectedPublishedCrop,
  farmerDemands,
  farmerDemandsLoading,
  farmerDemandsError,
  onSelectTool,
  onSelectCropOnHub,
  onOpenCropPicker,
}: PublicFarmingToolsHomeProps) {
  const { isOpen: isMekaChatOpen, openChatWithPrompt, setPendingImage } = useMekaAiChat()
  const { provinces: provincesWithCommunes } = useSouthernProvinces()

  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const isBuyer = isAuthenticated && user?.role === 'BUYER'

  const [selectedLocation, setSelectedLocation] = useState<SelectedWeatherLocation>(() =>
    readPersistedWeatherLocation()
  )
  const [marketProvinceCode, setMarketProvinceCode] = useState<string>('ALL')
  const [activeDialogTool, setActiveDialogTool] = useState<PublicQuickToolId | null>(null)
  const lastDialogTriggerRef = useRef<HTMLButtonElement | null>(null)
  const marketSectionRef = useRef<HTMLElement | null>(null)

  // Section 4 Meka AI image staging & diagnosis context state (with async decode sequence guard)
  const mekaSectionRef = useRef<HTMLElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const imageLoadSeqRef = useRef<number>(0)
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false)
  const [stagedImageDataUrl, setStagedImageDataUrl] = useState<string | null>(null)
  const [stagedImageName, setStagedImageName] = useState<string | null>(null)
  const [stagedImageError, setStagedImageError] = useState<string | null>(null)
  const [isPromptAccordionOpen, setIsPromptAccordionOpen] = useState<boolean>(false)
  const [isImageLightboxOpen, setIsImageLightboxOpen] = useState<boolean>(false)
  const [guestAuthModalOpen, setGuestAuthModalOpen] = useState<boolean>(false)

  const activeDirectoryCrop = useMemo(
    () => findUnifiedCropBySlug(cropDirectory, workspace.catalogCropSlug),
    [cropDirectory, workspace.catalogCropSlug]
  )

  const diagnosisProfile = useMemo(
    () =>
      getCropDiagnosisProfile({
        cropSlug: workspace.publishedCropSlug || workspace.catalogCropSlug,
        cropName: workspace.cropName,
        categoryKey: activeDirectoryCrop?.categoryKey ?? selectedPublishedCrop?.category?.key ?? null,
      }),
    [
      workspace.publishedCropSlug,
      workspace.catalogCropSlug,
      workspace.cropName,
      activeDirectoryCrop,
      selectedPublishedCrop,
    ]
  )

  const activeCropContextKey = `${workspace.catalogCropSlug}::${workspace.cropName}`
  const [pestContextRecord, setPestContextRecord] = useState<{
    cropKey: string
    context: PestDiagnosisContextState
    customPrompt: string
    isCustomEdited: boolean
  }>(() => ({
    cropKey: activeCropContextKey,
    context: createInitialPestDiagnosisContext(),
    customPrompt: '',
    isCustomEdited: false,
  }))

  // Auto-derive fresh context whenever the active crop changes (zero setState-in-effect)
  const pestContext =
    pestContextRecord.cropKey === activeCropContextKey
      ? pestContextRecord.context
      : createInitialPestDiagnosisContext()
  const isCustomPromptEdited =
    pestContextRecord.cropKey === activeCropContextKey ? pestContextRecord.isCustomEdited : false
  const customPromptDraft =
    pestContextRecord.cropKey === activeCropContextKey ? pestContextRecord.customPrompt : ''

  const synthesizedDiagnosisPrompt = useMemo(
    () =>
      buildPestDiagnosisPrompt({
        cropName: workspace.cropName,
        cropSlug: workspace.publishedCropSlug || workspace.catalogCropSlug,
        categoryKey: activeDirectoryCrop?.categoryKey ?? selectedPublishedCrop?.category?.key ?? null,
        plantPart: pestContext.plantPart,
        symptoms: pestContext.symptoms,
        additionalNotes: pestContext.additionalNotes,
      }),
    [
      workspace.cropName,
      workspace.publishedCropSlug,
      workspace.catalogCropSlug,
      activeDirectoryCrop,
      selectedPublishedCrop,
      pestContext,
    ]
  )

  const effectiveDiagnosisPrompt = isCustomPromptEdited
    ? customPromptDraft
    : synthesizedDiagnosisPrompt

  useEffect(() => {
    if (!isImageLightboxOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsImageLightboxOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isImageLightboxOpen])

  const handleSelectWeatherLocation = (nextLoc: SelectedWeatherLocation) => {
    setSelectedLocation(nextLoc)
    writePersistedWeatherLocation(nextLoc)
  }

  const quickCrops = useMemo(
    () =>
      V6_HERO_QUICK_SLUGS.map((slug) => findUnifiedCropBySlug(cropDirectory, slug)).filter(
        (c): c is UnifiedCropDirectoryItem => c !== null
      ),
    [cropDirectory]
  )

  const heroCropPhoto = useMemo(
    () =>
      getCropPhotoAsset(
        workspace.catalogCropSlug,
        workspace.cropName,
        workspace.publishedCropSlug
      ),
    [workspace.catalogCropSlug, workspace.cropName, workspace.publishedCropSlug]
  )

  const filteredFarmerDemands = useMemo(() => {
    if (!isFarmer) return []
    const cropTerms = [workspace.cropName, ...(activeDirectoryCrop?.aliases ?? [])]
      .map((t) => normalizeVietnameseSearchText(t))
      .filter((t) => t.length >= 2)

    return farmerDemands
      .filter((d) => {
        const cropMatch =
          (selectedPublishedCrop?.id &&
            d.crop_id !== null &&
            Number(d.crop_id) === Number(selectedPublishedCrop.id)) ||
          cropTerms.some((term) =>
            normalizeVietnameseSearchText(`${d.crop_name || ''} ${d.title || ''}`).includes(term)
          )
        if (!cropMatch) return false
        return matchesCanonicalProvince(d, marketProvinceCode)
      })
      .sort((a, b) =>
        (b.updated_at || b.published_at || '').localeCompare(a.updated_at || a.published_at || '')
      )
      .slice(0, 5)
  }, [
    isFarmer,
    farmerDemands,
    workspace.cropName,
    activeDirectoryCrop,
    selectedPublishedCrop,
    marketProvinceCode,
  ])

  const cropLibraryUrl = buildCropLibraryUrl(workspace, 'overview')
  const mapUrl = buildMapFilterUrl(workspace, selectedPublishedCrop, null)
  const outputSupportUrl = isFarmer
    ? '/farmer/output-support'
    : isBuyer
      ? '/buyer/supply'
      : buildOutputSupportUrl(workspace, selectedPublishedCrop, null)
  const otherDemandsUrl = isFarmer
    ? '/farmer/output-support?tab=matches'
    : isBuyer
      ? '/buyer/supply'
      : outputSupportUrl
  const portalUrl = isFarmer
    ? '/farmer'
    : isBuyer
      ? '/buyer'
      : `/login?redirect=${encodeURIComponent('/farmer')}`
  const portalTitle = isBuyer ? 'Cổng Thương nhân' : 'Cổng Nông dân'
  const portalSubtitle = isBuyer
    ? 'Quản lý nhu cầu & nguồn cung'
    : 'Quản lý vườn & nhật ký'

  const handleCardActivate = (
    card: ToolCardSpec,
    triggerEl: HTMLButtonElement | null
  ) => {
    if (card.action.kind === 'fullTool') {
      onSelectTool(card.action.tool)
      return
    }
    if (card.action.kind === 'dialog') {
      lastDialogTriggerRef.current = triggerEl
      setActiveDialogTool(card.action.dialogTool)
      return
    }
    if (card.action.kind === 'market') {
      marketSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      marketSectionRef.current?.focus({ preventScroll: true })
    }
  }

  const handleCloseQuickDialog = () => {
    setActiveDialogTool(null)
    window.setTimeout(() => {
      lastDialogTriggerRef.current?.focus()
    }, 20)
  }

  const resetPestDiagnosisContext = () => {
    setPestContextRecord({
      cropKey: activeCropContextKey,
      context: createInitialPestDiagnosisContext(),
      customPrompt: '',
      isCustomEdited: false,
    })
    setIsPromptAccordionOpen(false)
    setIsImageLightboxOpen(false)
  }

  // Section 4 Meka AI handlers — unified 4MB JPG/PNG/WebP + browser decode validation (upload, drag-drop, Ctrl+V)
  const handleTriggerImagePicker = () => {
    if (!isAuthenticated || !user) {
      setGuestAuthModalOpen(true)
      return
    }
    fileInputRef.current?.click()
  }

  const handleSelectLeafImageFile = async (file: File | null, isClipboardPaste = false) => {
    if (!isAuthenticated || !user) {
      if (file) {
        setGuestAuthModalOpen(true)
      }
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    const seq = ++imageLoadSeqRef.current
    setStagedImageError(null)
    if (!file) return

    try {
      const dataUrl = await encodeCropImageToDataUrl(file)
      if (seq !== imageLoadSeqRef.current) return
      const displayName = isClipboardPaste ? resolvePastedImageName(file) : file.name
      setStagedImageDataUrl(dataUrl)
      setStagedImageName(displayName)
      resetPestDiagnosisContext()
    } catch (err) {
      if (seq !== imageLoadSeqRef.current) return
      setStagedImageDataUrl(null)
      setStagedImageName(null)
      resetPestDiagnosisContext()
      setStagedImageError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể đọc tệp ảnh vừa chọn. Vui lòng chọn ảnh JPG, PNG hoặc WebP tối đa 4 MB.'
      )
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleSection4Paste = (event: React.ClipboardEvent<HTMLElement>) => {
    if (isMekaChatOpen) return
    const pastedImage = extractImageFileFromClipboardData(event.clipboardData)
    if (!pastedImage) return
    event.preventDefault()
    event.stopPropagation()
    if (!isAuthenticated || !user) {
      setGuestAuthModalOpen(true)
      return
    }
    void handleSelectLeafImageFile(pastedImage, true)
  }

  // Scoped document paste support when user pastes an image (e.g. Win+Shift+S) on /farming-tools
  // without focusing another text input, quick calculator dialog, or the open Meka AI chatbot.
  const selectLeafImageRef = useRef(handleSelectLeafImageFile)
  useEffect(() => {
    selectLeafImageRef.current = handleSelectLeafImageFile
  })

  useEffect(() => {
    const handleWindowPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || isMekaChatOpen || activeDialogTool !== null) {
        return
      }

      const target = event.target as HTMLElement | null
      if (target) {
        if (target.closest('[data-testid="meka-ai-dialog"]')) {
          return
        }
        const inSection4 = Boolean(mekaSectionRef.current?.contains(target))
        if (!inSection4) {
          const tag = target.tagName
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
            return
          }
        }
      }

      const pastedImage = extractImageFileFromClipboardData(event.clipboardData)
      if (!pastedImage) {
        return
      }

      event.preventDefault()
      if (!isAuthenticated || !user) {
        setGuestAuthModalOpen(true)
        return
      }
      void selectLeafImageRef.current(pastedImage, true)
    }

    window.addEventListener('paste', handleWindowPaste)
    return () => window.removeEventListener('paste', handleWindowPaste)
  }, [isMekaChatOpen, activeDialogTool, isAuthenticated, user])

  useEffect(() => {
    if (!guestAuthModalOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGuestAuthModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [guestAuthModalOpen])

  const handleClearStagedImage = () => {
    imageLoadSeqRef.current += 1
    setStagedImageDataUrl(null)
    setStagedImageName(null)
    setStagedImageError(null)
    resetPestDiagnosisContext()
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSelectPlantPart = (partId: PlantPartId) => {
    setPestContextRecord((prev) => {
      const base =
        prev.cropKey === activeCropContextKey
          ? prev.context
          : createInitialPestDiagnosisContext()
      return {
        cropKey: activeCropContextKey,
        context: { ...base, plantPart: partId },
        customPrompt: prev.cropKey === activeCropContextKey ? prev.customPrompt : '',
        isCustomEdited: prev.cropKey === activeCropContextKey ? prev.isCustomEdited : false,
      }
    })
  }

  const handleTogglePestSymptom = (symptomId: PestSymptomId) => {
    setPestContextRecord((prev) => {
      const base =
        prev.cropKey === activeCropContextKey
          ? prev.context
          : createInitialPestDiagnosisContext()
      return {
        cropKey: activeCropContextKey,
        context: { ...base, symptoms: toggleSymptomSelection(base.symptoms, symptomId) },
        customPrompt: prev.cropKey === activeCropContextKey ? prev.customPrompt : '',
        isCustomEdited: prev.cropKey === activeCropContextKey ? prev.isCustomEdited : false,
      }
    })
  }

  const handleChangeAdditionalNotes = (value: string) => {
    const trimmed = value.slice(0, PEST_DIAGNOSIS_NOTE_MAX_LENGTH)
    setPestContextRecord((prev) => {
      const base =
        prev.cropKey === activeCropContextKey
          ? prev.context
          : createInitialPestDiagnosisContext()
      return {
        cropKey: activeCropContextKey,
        context: { ...base, additionalNotes: trimmed },
        customPrompt: prev.cropKey === activeCropContextKey ? prev.customPrompt : '',
        isCustomEdited: prev.cropKey === activeCropContextKey ? prev.isCustomEdited : false,
      }
    })
  }

  const handleConfirmSendImageToMekaAi = () => {
    if (!stagedImageDataUrl || !stagedImageName) return
    const finalPrompt = effectiveDiagnosisPrompt.trim() || synthesizedDiagnosisPrompt
    setPendingImage(stagedImageDataUrl, stagedImageName)
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      prompt: finalPrompt,
    })
  }

  const handleOpenMekaAiQuestion = () => {
    if (!isAuthenticated || !user) {
      openChatWithPrompt({
        cropName: workspace.cropName,
        cropSlug: workspace.publishedCropSlug,
      })
      return
    }
    openChatWithPrompt({
      cropName: workspace.cropName,
      cropSlug: workspace.publishedCropSlug,
      prompt: `Nhờ Meka AI hướng dẫn nhận biết và phòng trừ sâu bệnh hại chính trên cây ${workspace.cropName}.`,
    })
  }

  const hasSoilWaterReading = workspaceOverview.condition.tone !== 'neutral'

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* ==================================================================== */}
      {/* SECTION 1 — HERO BANNER V6 (~280-300px desktop, dedicated crop art)  */}
      {/* ==================================================================== */}
      <section
        aria-label="Công cụ nông vụ"
        data-testid="public-hero-banner"
        className="relative rounded-[22px] overflow-hidden bg-[#073F32] text-white min-h-[268px] lg:min-h-[292px] flex items-center shadow-[0_10px_28px_rgba(7,63,50,0.14)]"
      >
        {/* High-res dynamic real agricultural photo positioned to highlight subject on the right */}
        <img
          src={heroCropPhoto.src}
          alt=""
          aria-hidden="true"
          data-testid="hero-crop-photo"
          className="absolute inset-0 w-full h-full object-cover object-[72%_center] transition-opacity duration-300"
        />

        {/* Smooth forest-green readability gradient preserving natural light on right subject */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(96deg, rgba(7,63,50,0.96) 0%, rgba(7,63,50,0.88) 42%, rgba(7,63,50,0.48) 68%, rgba(7,63,50,0.12) 100%)',
          }}
        />

        <div className="relative z-10 w-full px-6 py-6 sm:px-8 sm:py-7 lg:px-10 lg:py-8 space-y-4">
          <div className="max-w-[540px] space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-[13px] font-bold tracking-wide uppercase text-[#A7F3D0]">
              <Leaf className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Hỗ trợ canh tác Nam Bộ</span>
            </div>

            <h1 className="font-heading font-extrabold text-[32px] sm:text-[38px] lg:text-[42px] leading-[1.12] tracking-[-0.02em] text-white">
              Công cụ nông vụ
            </h1>

            <p className="text-[15.5px] sm:text-[16.5px] text-[#E6F4EC] leading-[1.5] max-w-[490px]">
              Lên kế hoạch mùa vụ, tính nhanh vật tư và chăm sóc vườn&nbsp;cây hiệu quả mỗi&nbsp;ngày.
            </p>
          </div>

          {/* Primary Crop Picker + Explore 52 Crops */}
          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            <button
              type="button"
              id="public-hero-crop-picker-btn"
              onClick={onOpenCropPicker}
              className="min-h-[46px] px-4 py-2 rounded-full bg-white hover:bg-[#F0FDF4] text-[#102A21] text-[15.5px] font-extrabold inline-flex items-center gap-2.5 whitespace-nowrap shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#073F32]"
            >
              <CropCatalogIcon slug={workspace.catalogCropSlug} className="w-5 h-5 shrink-0" />
              <span className="whitespace-nowrap">{workspace.cropName}</span>
              <ChevronDown className="w-4 h-4 text-[#087A43] shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenCropPicker}
              className="min-h-[46px] px-4 py-2 rounded-full bg-white/12 hover:bg-white/22 border border-white/25 text-white text-[15px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span>Khám phá {cropDirectory.length} cây</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Popular Crop Quick Chips (scrollable on small mobile, wrap on desktop) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible">
            {quickCrops.map((crop) => {
              const isSelected = crop.catalogSlug === workspace.catalogCropSlug
              return (
                <button
                  key={crop.catalogSlug}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectCropOnHub(crop)}
                  className={`min-h-[38px] px-3 py-1 rounded-full text-[13.5px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    isSelected
                      ? 'bg-[#DCFCE7] text-[#102A21] shadow-sm'
                      : 'bg-[#073F32]/75 hover:bg-[#073F32]/95 text-[#EAF7EF] border border-white/20'
                  }`}
                >
                  <CropCatalogIcon slug={crop.catalogSlug} className="w-4 h-4 shrink-0" />
                  <span>{crop.name}</span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* SECTION 2 — V6 COMPACT 3-COLUMN WEATHER DASHBOARD                    */}
      {/* ==================================================================== */}
      <WeatherForecastSection
        selectedLocation={selectedLocation}
        provincesWithCommunes={provincesWithCommunes}
        onSelectLocation={handleSelectWeatherLocation}
      />

      {/* ==================================================================== */}
      {/* SECTION 3 — 8 DISTINCTIVE FARMING TOOLS (V6 Custom Illustrations)    */}
      {/* ==================================================================== */}
      <section
        aria-labelledby="public-tools-grid-heading"
        data-testid="public-tools-grid"
        className="space-y-4 sm:space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1.5">
          <div className="space-y-0.5">
            <h2
              id="public-tools-grid-heading"
              className="font-heading font-extrabold text-[24px] sm:text-[28px] text-[#102A21] tracking-tight leading-tight"
            >
              Bạn cần làm gì hôm nay?
            </h2>
            <p className="text-[15.5px] text-[#586B61]">
              Công cụ canh tác đang áp dụng cho{' '}
              <strong className="text-[#102A21]">{workspace.cropName}</strong> — các công cụ kiểm
              tra &amp; tính toán dùng ngay không cần đăng nhập (riêng Giá thu mua dành cho tài
              khoản Nông dân).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {TOOL_CARDS.map((card) => {
            const isSoilCard = card.id === 'soil-water'
            return (
              <button
                key={card.id}
                type="button"
                data-testid={`public-tool-card-${card.id}`}
                onClick={(e) => handleCardActivate(card, e.currentTarget)}
                className={`group relative overflow-hidden h-full min-h-[196px] text-left rounded-[18px] border border-[#E1EBE4] ${card.surfaceTintClass} ${card.hoverBorderClass} shadow-[0_2px_8px_rgba(16,42,33,0.035)] hover:shadow-[0_12px_24px_rgba(16,42,33,0.09)] hover:-translate-y-1 motion-reduce:transform-none p-5 flex flex-col justify-between gap-3.5 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087A43] focus-visible:ring-offset-2`}
              >
                {/* Organic subtle decorative corner shape */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 110 110"
                  fill="none"
                  className={`pointer-events-none absolute -top-2 -right-2 w-24 h-24 opacity-[0.07] transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none ${card.motifColorClass}`}
                >
                  <path
                    d="M36 0h74v74C92 70 72 64 56 48 40 32 38 14 36 0Z"
                    fill="currentColor"
                  />
                </svg>

                <div className="relative z-10 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="transition-transform duration-200 group-hover:scale-105 motion-reduce:transform-none">
                      <FarmingToolIllustration kind={card.illustration} className="w-[52px] h-[52px]" />
                    </div>

                    {isSoilCard && (
                      <span
                        data-testid="soil-card-status-badge"
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[12px] font-bold whitespace-nowrap ${getConditionBadgeClass(
                          workspaceOverview.condition.tone
                        )}`}
                      >
                        {hasSoilWaterReading
                          ? workspaceOverview.condition.shortLabel
                          : 'Chưa đo'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-heading font-semibold text-[18.5px] text-[#102A21] leading-snug">
                      {card.title}
                    </h3>
                    <p className="text-[14.5px] sm:text-[15px] text-[#586B61] leading-[1.48] line-clamp-2">
                      {card.description}
                    </p>
                  </div>
                </div>

                <span
                  className={`relative z-10 inline-flex items-center gap-1.5 text-[15px] font-bold ${card.ctaTextClass}`}
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none shrink-0"
                    aria-hidden="true"
                  />
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* ==================================================================== */}
      {/* SECTION 4 — MEKA AI PEST/DISEASE IMAGE DIAGNOSIS SECTION             */}
      {/* ==================================================================== */}
      <section
        ref={mekaSectionRef}
        tabIndex={-1}
        onPaste={handleSection4Paste}
        aria-labelledby="public-meka-ai-heading"
        data-testid="public-meka-ai-section"
        className="rounded-[24px] bg-[#EBF7F0] border border-[#C6E3D2] p-5 sm:p-7 lg:p-9 focus:outline-none"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Chọn ảnh cây trồng để gửi Meka AI"
          className="hidden"
          onChange={(e) => void handleSelectLeafImageFile(e.target.files?.[0] ?? null)}
        />

        {!(isAuthenticated && user && stagedImageDataUrl) ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Left: Mascot, real leaf inspection visual, headline & direct ask CTA */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  <img
                    src={ECOSYSTEM_PHOTOS.pestInspect}
                    alt="Quan sát lá cây trồng ngoài vườn"
                    className="w-20 h-20 rounded-2xl object-cover border border-[#C6E3D2] shadow-sm"
                  />
                  <img
                    src={MEKA_AI_AVATAR_SRC}
                    alt=""
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full border-2 border-white bg-white object-contain absolute -bottom-2 -right-2 shadow-sm"
                  />
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-[#C6E3D2] text-[13.5px] font-bold text-[#166534]">
                  Trợ lý kỹ thuật Meka AI
                </span>
              </div>

              <div className="space-y-2">
                <h2
                  id="public-meka-ai-heading"
                  className="font-heading font-extrabold text-[28px] sm:text-[32px] text-[#063D2C] tracking-tight leading-tight"
                >
                  Cây trồng đang gặp vấn đề?
                </h2>
                <p className="text-[16px] sm:text-[17px] text-[#334155] leading-relaxed">
                  Gửi hình ảnh để Meka AI hỗ trợ nhận biết dấu hiệu sâu bệnh trên{' '}
                  <strong className="text-[#063D2C]">{workspace.cropName}</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  id="public-meka-ask-btn"
                  onClick={handleOpenMekaAiQuestion}
                  className="min-h-[48px] px-6 py-2.5 rounded-full bg-[#166534] hover:bg-[#14532D] text-white text-[16px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] focus-visible:ring-offset-2"
                >
                  <MessageSquareText className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Hỏi Meka AI</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  id="public-meka-upload-btn"
                  onClick={handleTriggerImagePicker}
                  className="min-h-[48px] px-5 py-2.5 rounded-full bg-white hover:bg-[#FAFAF7] border border-[#B5DAC4] hover:border-[#166534] text-[#063D2C] text-[15.5px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534]"
                >
                  <ImagePlus className="w-5 h-5 text-[#166534] shrink-0" aria-hidden="true" />
                  <span>Chọn ảnh</span>
                </button>
              </div>
            </div>

            {/* Right: Dashed Drag & Drop Zone (opens clean login notice when Guest tries to use it) */}
            <div className="lg:col-span-6">
              <div
                data-testid="public-meka-dropzone"
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDraggingOver(true)
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDraggingOver(false)
                  if (!isAuthenticated || !user) {
                    setGuestAuthModalOpen(true)
                    return
                  }
                  void handleSelectLeafImageFile(e.dataTransfer.files?.[0] ?? null)
                }}
                onClick={handleTriggerImagePicker}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleTriggerImagePicker()
                  }
                }}
                className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${
                  isDraggingOver
                    ? 'border-[#166534] bg-[#DCFCE7]/70'
                    : 'border-[#86C7A3] bg-white/85 hover:border-[#166534] hover:bg-white'
                }`}
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECF8F0] text-[#166534] flex items-center justify-center mb-3.5">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="text-[16.5px] font-bold text-[#063D2C]">
                  Chọn ảnh, kéo thả hoặc Ctrl + V để dán ảnh
                </div>
                <p className="text-[14.5px] text-[#475569] mt-1">
                  Hỗ trợ ảnh chụp màn hình, JPG, PNG, WEBP (tối đa 4 MB). Ảnh chỉ gửi sau khi bạn
                  xác nhận.
                </p>
              </div>

              {stagedImageError && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-[14.5px] text-[#991B1B]"
                >
                  {stagedImageError}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Uploaded Image Mode: Balanced 45/55 Desktop 2-Column Workspace (1-Column on Mobile) */
          <div data-testid="public-meka-image-preview" className="space-y-5">
            {/* Compact Header Bar (eliminates whitespace & duplicate CTAs) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={MEKA_AI_AVATAR_SRC}
                  alt=""
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full border-2 border-white bg-white object-contain shadow-sm shrink-0"
                />
                <div className="min-w-0">
                  <h2
                    id="public-meka-ai-heading"
                    className="font-heading font-extrabold text-[22px] sm:text-[26px] text-[#063D2C] tracking-tight leading-tight"
                  >
                    Nhận diện dấu hiệu sâu bệnh — {workspace.cropName}
                  </h2>
                  <p className="text-[14px] text-[#475569] mt-0.5">
                    Bổ sung ngữ cảnh tùy chọn bên phải rồi bấm phân tích để mở khung chat Meka AI xác nhận gửi.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] gap-5 lg:gap-7 items-start">
              {/* Left Column (45%): Large Object-Contain Preview + Zoom + Crop + Replace/Remove */}
              <div className="min-w-0 rounded-2xl bg-white border border-[#C6E3D2] p-4 sm:p-5 space-y-3.5 shadow-sm">
                <div className="relative rounded-xl bg-[#F4F8F5] border border-[#DCEAE1] overflow-hidden h-[240px] sm:h-[280px] lg:h-[310px] flex items-center justify-center group">
                  <img
                    src={stagedImageDataUrl}
                    alt={`Xem trước ảnh ${stagedImageName || ''}`}
                    onClick={() => setIsImageLightboxOpen(true)}
                    className="w-full h-full object-contain cursor-zoom-in p-2"
                  />
                  <button
                    type="button"
                    data-testid="public-meka-zoom-image"
                    onClick={() => setIsImageLightboxOpen(true)}
                    className="absolute bottom-3 right-3 min-h-[36px] px-3 py-1.5 rounded-full bg-[#063D2C]/85 hover:bg-[#063D2C] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <ZoomIn className="w-4 h-4" aria-hidden="true" />
                    <span>Phóng to</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <span
                    data-testid="public-meka-crop-chip"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF7EF] text-[#166534] text-[13px] font-bold shrink-0"
                  >
                    <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{workspace.cropName}</span>
                  </span>
                  <span
                    title={stagedImageName || undefined}
                    className="text-[13.5px] font-medium text-[#586B61] truncate min-w-0 flex-1 text-right"
                  >
                    {stagedImageName}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="public-meka-replace-image"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#166534] hover:text-[#063D2C] text-[#334155] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Thay ảnh</span>
                  </button>
                  <button
                    type="button"
                    data-testid="public-meka-clear-image"
                    onClick={handleClearStagedImage}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Xóa ảnh</span>
                  </button>
                </div>

                {stagedImageError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-[13.5px] text-[#991B1B]"
                  >
                    {stagedImageError}
                  </div>
                )}
              </div>

              {/* Right Column (55%): Crop-Aware Parts, Symptoms, Optional Note, Collapsible Prompt & Primary CTA */}
              <div
                data-testid="public-meka-diagnosis-context"
                className="min-w-0 rounded-2xl bg-white border border-[#C6E3D2] p-4 sm:p-5 lg:p-6 space-y-4 shadow-sm"
              >
                {/* 1. Affected Plant Part (dynamic by crop) */}
                <div className="space-y-2">
                  <div className="text-[14px] font-bold text-[#063D2C]">
                    Bộ phận bị ảnh hưởng{' '}
                    <span className="font-normal text-[#586B61]">(tùy chọn)</span>
                  </div>
                  <div
                    role="group"
                    aria-label="Chọn bộ phận cây bị ảnh hưởng"
                    className="flex flex-wrap gap-2"
                  >
                    {diagnosisProfile.plantParts.map((part) => {
                      const active = pestContext.plantPart === part.id
                      return (
                        <button
                          key={part.id}
                          type="button"
                          data-testid={`pest-part-${part.id}`}
                          aria-pressed={active}
                          onClick={() => handleSelectPlantPart(part.id)}
                          className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-[13.5px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${
                            active
                              ? 'bg-[#166534] text-white border-[#166534]'
                              : 'bg-[#FAFAF7] text-[#334155] border-[#DCEAE1] hover:border-[#166534] hover:text-[#063D2C]'
                          }`}
                        >
                          {part.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 2. Observed Symptoms (dynamic by crop, multi-select, optional) */}
                <div className="space-y-2">
                  <div className="text-[14px] font-bold text-[#063D2C]">
                    Triệu chứng quan sát thấy{' '}
                    <span className="font-normal text-[#586B61]">(chọn nhiều, không bắt buộc)</span>
                  </div>
                  <div
                    role="group"
                    aria-label="Chọn triệu chứng quan sát thấy"
                    className="flex flex-wrap gap-2"
                  >
                    {diagnosisProfile.symptoms.map((symptom) => {
                      const active = pestContext.symptoms.includes(symptom.id)
                      return (
                        <button
                          key={symptom.id}
                          type="button"
                          data-testid={`pest-symptom-${symptom.id}`}
                          aria-pressed={active}
                          onClick={() => handleTogglePestSymptom(symptom.id)}
                          className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-[13.5px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${
                            active
                              ? 'bg-[#EAF7EF] text-[#063D2C] border-[#166534] ring-1 ring-[#166534]/20'
                              : 'bg-white text-[#475569] border-[#DCEAE1] hover:border-[#166534] hover:text-[#063D2C]'
                          }`}
                        >
                          {symptom.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 3. Optional Additional Description (spellCheck off for Vietnamese) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="public-meka-pest-notes"
                    className="block text-[14px] font-bold text-[#063D2C]"
                  >
                    Mô tả bổ sung{' '}
                    <span className="font-normal text-[#586B61]">(tùy chọn)</span>
                  </label>
                  <input
                    id="public-meka-pest-notes"
                    type="text"
                    spellCheck={false}
                    value={pestContext.additionalNotes}
                    maxLength={PEST_DIAGNOSIS_NOTE_MAX_LENGTH}
                    onChange={(e) => handleChangeAdditionalNotes(e.target.value)}
                    placeholder={diagnosisProfile.notePlaceholder}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DCEAE1] bg-[#FAFAF7] text-[14.5px] text-[#102A21] placeholder:text-[#64746B] focus:outline-none focus:border-[#166534] focus:bg-white transition-colors"
                  />
                </div>

                {/* 4. Collapsible Prompt Accordion */}
                <div className="rounded-xl border border-[#E1EBE4] bg-[#FAFAF7] overflow-hidden">
                  <button
                    type="button"
                    data-testid="public-meka-prompt-accordion-toggle"
                    aria-expanded={isPromptAccordionOpen}
                    onClick={() => setIsPromptAccordionOpen((prev) => !prev)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-[13.5px] font-semibold text-[#063D2C] hover:bg-[#F1F8F3] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <span>Xem và chỉnh sửa câu hỏi</span>
                      {isCustomPromptEdited && (
                        <span className="px-2 py-0.5 rounded-full bg-[#EAF7EF] text-[#166534] text-[11.5px] font-bold">
                          Đã chỉnh sửa
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#586B61] transition-transform duration-200 shrink-0 ${
                        isPromptAccordionOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isPromptAccordionOpen && (
                    <div className="px-3.5 pb-3.5 pt-1 border-t border-[#E6F1EA] space-y-2 bg-white">
                      {isCustomPromptEdited && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setPestContextRecord((prev) => ({
                                cropKey: activeCropContextKey,
                                context:
                                  prev.cropKey === activeCropContextKey
                                    ? prev.context
                                    : createInitialPestDiagnosisContext(),
                                customPrompt: '',
                                isCustomEdited: false,
                              }))
                            }}
                            className="text-[12.5px] font-semibold text-[#166534] hover:underline cursor-pointer"
                          >
                            Đồng bộ lại theo lựa chọn
                          </button>
                        </div>
                      )}
                      <textarea
                        id="public-meka-prompt-preview"
                        data-testid="public-meka-prompt-preview"
                        spellCheck={false}
                        rows={3}
                        value={effectiveDiagnosisPrompt}
                        onChange={(e) => {
                          const nextVal = e.target.value
                          setPestContextRecord((prev) => ({
                            cropKey: activeCropContextKey,
                            context:
                              prev.cropKey === activeCropContextKey
                                ? prev.context
                                : createInitialPestDiagnosisContext(),
                            customPrompt: nextVal,
                            isCustomEdited: true,
                          }))
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#DCEAE1] bg-[#FAFAF7] text-[13.5px] leading-relaxed text-[#102A21] focus:outline-none focus:border-[#166534] focus:bg-white transition-colors resize-y"
                      />
                    </div>
                  )}
                </div>

                {/* 5. Prominent Primary CTA (opens chatbot for user confirmation) */}
                <div className="pt-1 space-y-1.5">
                  <button
                    type="button"
                    data-testid="public-meka-confirm-send"
                    onClick={handleConfirmSendImageToMekaAi}
                    className="w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15.5px] font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] focus-visible:ring-offset-2"
                  >
                    <MessageSquareText className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>Phân tích với Meka AI</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>
                  <p className="text-[12.5px] text-[#586B61]">
                    Mở khung chat Meka AI kèm ảnh và câu hỏi để bạn kiểm tra lại trước khi gửi.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen Lightbox Modal for Uploaded Image Preview */}
        {isImageLightboxOpen && stagedImageDataUrl && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Xem phóng to ảnh ${stagedImageName || ''}`}
            data-testid="public-meka-image-lightbox"
            onClick={() => setIsImageLightboxOpen(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full max-h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#E1EBE4]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAF7EF] text-[#166534] text-[12.5px] font-bold shrink-0">
                    <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{workspace.cropName}</span>
                  </span>
                  <span className="text-[14px] font-semibold text-[#102A21] truncate">
                    {stagedImageName}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Đóng xem phóng to"
                  onClick={() => setIsImageLightboxOpen(false)}
                  className="w-9 h-9 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="bg-[#0F172A] flex items-center justify-center p-3 sm:p-4 overflow-auto max-h-[calc(90vh-60px)]">
                <img
                  src={stagedImageDataUrl}
                  alt={`Phóng to ảnh ${stagedImageName || ''}`}
                  className="max-w-full max-h-[78vh] object-contain rounded-lg"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ==================================================================== */}
      {/* SECTION 5 — MARKET PRICES & BUYER DEMANDS V6 (Compact Horizontal)    */}
      {/* ==================================================================== */}
      <section
        id="section-market-prices"
        ref={marketSectionRef}
        tabIndex={-1}
        aria-labelledby="public-market-heading"
        data-testid="public-market-section"
        className="bg-white rounded-[20px] border border-[#E1EBE4] shadow-[0_2px_10px_rgba(16,42,33,0.035)] p-5 sm:p-6 space-y-4 focus:outline-none"
      >
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
            <h2
              id="public-market-heading"
              className="font-heading font-extrabold text-[22px] sm:text-[26px] text-[#102A21] tracking-tight leading-tight"
            >
              Giá và nhu cầu thu mua — {workspace.cropName}
            </h2>
            <p className="text-[14px] text-[#586B61]">
              Giá đề nghị tham khảo từ đơn vị thu mua trên MEKAGREEN
            </p>
          </div>

          {/* 8-Province Filter Chips (shown for authenticated Farmer viewing live buyer demands) */}
          {isFarmer && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
              <button
                type="button"
                onClick={() => setMarketProvinceCode('ALL')}
                className={`min-h-[38px] px-3.5 py-1 rounded-full text-[13.5px] font-bold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  marketProvinceCode === 'ALL'
                    ? 'bg-[#087A43] text-white border-[#087A43]'
                    : 'bg-[#F8FAF7] text-[#334155] border-[#E1EBE4] hover:border-[#087A43]'
                }`}
              >
                Tất cả Nam Bộ
              </button>
              {CANONICAL_SOUTHERN_PROVINCES.map((prov) => {
                const active = marketProvinceCode === prov.code
                return (
                  <button
                    key={prov.code}
                    type="button"
                    onClick={() => setMarketProvinceCode(prov.code)}
                    className={`min-h-[38px] px-3.5 py-1 rounded-full text-[13.5px] font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#087A43] text-white border-[#087A43]'
                        : 'bg-[#F8FAF7] text-[#334155] border-[#E1EBE4] hover:border-[#087A43]'
                    }`}
                  >
                    {prov.shortName}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {!isAuthenticated ? (
          <div
            data-testid="public-market-guest-notice"
            className="pt-4 border-t border-[#EDF4EF] flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
              <MarketEmptyBasketIllustration className="w-20 h-16 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <h3 className="font-heading font-bold text-[18px] text-[#102A21]">
                  Đăng nhập tài khoản Nông dân để xem nhu cầu và giá thu mua.
                </h3>
                <p className="text-[15px] text-[#586B61]">
                  Danh sách nhu cầu thu mua đã kiểm duyệt từ thương nhân được mở riêng cho tài khoản
                  Nông dân trên MEKAGREEN.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                to={`/login?redirect=${encodeURIComponent('/farming-tools')}`}
                data-testid="public-market-login-cta"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#087A43] hover:bg-[#064E3B] text-white text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Đăng nhập</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to={outputSupportUrl}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#C6E3D2] bg-[#F8FAF7] hover:border-[#087A43] text-[#102A21] text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Xem Hỗ trợ đầu ra</span>
              </Link>
            </div>
          </div>
        ) : !isFarmer ? (
          <div
            data-testid="public-market-role-notice"
            className="pt-4 border-t border-[#EDF4EF] flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
              <MarketEmptyBasketIllustration className="w-20 h-16 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <h3 className="font-heading font-bold text-[18px] text-[#102A21]">
                  Chức năng tra cứu giá thu mua dành cho tài khoản Nông dân.
                </h3>
                <p className="text-[15px] text-[#586B61]">
                  {isBuyer
                    ? 'Bạn đang đăng nhập bằng tài khoản Thương nhân. Vui lòng quản lý nhu cầu thu mua hoặc khám phá nguồn cung tại Cổng Thương nhân.'
                    : 'Bạn đang đăng nhập bằng tài khoản Quản trị viên. Vui lòng theo dõi tin thu mua tại mục Kiểm duyệt của Cổng Quản trị.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {isBuyer ? (
                <>
                  <Link
                    to="/buyer/supply"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#087A43] hover:bg-[#064E3B] text-white text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Khám phá nguồn cung</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/buyer/demands"
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#C6E3D2] bg-[#F8FAF7] hover:border-[#087A43] text-[#102A21] text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Nhu cầu của tôi</span>
                  </Link>
                </>
              ) : (
                <Link
                  to="/admin/moderation?tab=demands"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#087A43] hover:bg-[#064E3B] text-white text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Mở Kiểm duyệt</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        ) : farmerDemandsLoading ? (
          <div className="space-y-2.5 pt-3 border-t border-[#EDF4EF]">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : isFarmer && farmerDemandsError ? (
          <div className="pt-3 border-t border-[#EDF4EF] text-[15px] text-[#92400E]">
            Tạm thời chưa tải được danh sách thu mua. Bạn có thể mở{' '}
            <Link to="/farmer/output-support" className="font-bold text-[#087A43] underline">
              Hỗ trợ đầu ra
            </Link>{' '}
            để xem trực tiếp.
          </div>
        ) : isFarmer && filteredFarmerDemands.length > 0 ? (
          <ul className="divide-y divide-[#EDF4EF] border-t border-[#EDF4EF]">
            {filteredFarmerDemands.map((demand) => {
              const price = formatReferencePriceDisplay(demand.reference_price)
              const canonicalProv =
                resolveCanonicalProvinceFromLegacyInput(demand.province_code) ??
                resolveCanonicalProvinceFromLegacyInput(demand.province?.name)
              const regionLabel = canonicalProv?.shortName || demand.province?.name || 'Nam Bộ'
              const orgName = demand.buyer_organization?.display_name?.trim()
              const qtyNum = Number(demand.required_quantity_kg)
              const qtyLabel =
                Number.isFinite(qtyNum) && qtyNum > 0
                  ? `${new Intl.NumberFormat('vi-VN').format(qtyNum)} kg`
                  : null
              const deadlineVi = demand.needed_to_date
                ? formatIsoToViDate(demand.needed_to_date)
                : null

              return (
                <li
                  key={demand.id}
                  className="py-3.5 first:pt-3.5 last:pb-0 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-bold text-[#102A21] leading-snug">
                        {demand.title || demand.crop_name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#EAF7EF] text-[#087A43] text-[12px] font-bold">
                        Đang mở
                      </span>
                    </div>
                    <div className="text-[14px] text-[#586B61] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#102A21]">
                        <MapPin className="w-3.5 h-3.5 text-[#087A43]" aria-hidden="true" />
                        {regionLabel}
                      </span>
                      {orgName && <span>{orgName}</span>}
                      {qtyLabel && <span>Số lượng: {qtyLabel}</span>}
                      {deadlineVi && <span>Hạn thu mua: {deadlineVi}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between md:justify-end gap-3.5 shrink-0">
                    <div
                      className={`text-[17.5px] font-extrabold tabular-nums ${
                        price.hasPrice ? 'text-[#087A43]' : 'text-[#586B61]'
                      }`}
                    >
                      {price.label}
                    </div>
                    <Link
                      to="/farmer/output-support?tab=matches"
                      className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#EAF7EF] hover:bg-[#DCFCE7] text-[#102A21] text-[14px] font-bold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Xem chi tiết</span>
                      <ArrowRight className="w-4 h-4 text-[#087A43]" aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          /* V6 Compact Horizontal Empty State (~200-240px total section height on Desktop) */
          <div
            data-testid="public-market-empty-state"
            className="pt-4 border-t border-[#EDF4EF] flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
              <MarketEmptyBasketIllustration className="w-20 h-16 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <h3 className="font-heading font-bold text-[18px] text-[#102A21]">
                  Chưa có nhu cầu thu mua phù hợp
                </h3>
                <p className="text-[15px] text-[#586B61]">
                  Thử chọn cây trồng hoặc khu vực khác để xem các tin thu mua hiện có.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {marketProvinceCode !== 'ALL' ? (
                <button
                  type="button"
                  onClick={() => setMarketProvinceCode('ALL')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#087A43] hover:bg-[#064E3B] text-white text-[14.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Xem khu vực khác</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  to={otherDemandsUrl}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#087A43] hover:bg-[#064E3B] text-white text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Xem khu vực khác</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              )}

              <Link
                to="/farmer/output-support?tab=listings"
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#C6E3D2] bg-[#F8FAF7] hover:border-[#087A43] text-[#102A21] text-[14.5px] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Đăng tin nguồn cung</span>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* ==================================================================== */}
      {/* SECTION 6 — QUICK ACCESS LINKS V6 (Horizontal Cards, ~120px)         */}
      {/* ==================================================================== */}
      <section
        aria-labelledby="public-lookup-heading"
        data-testid="public-lookup-links"
        className="space-y-3.5"
      >
        <h2
          id="public-lookup-heading"
          className="font-heading font-bold text-[20px] sm:text-[22px] text-[#102A21]"
        >
          Tra cứu thêm
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <Link
            to={cropLibraryUrl}
            className="group min-h-[96px] rounded-[16px] bg-[#F2F7F4] hover:bg-[#EAF7EF] border border-[#E1EBE4] hover:border-[#087A43] px-4 py-4 flex items-center gap-3.5 transition-all duration-200"
          >
            <span className="w-11 h-11 rounded-xl bg-white border border-[#DCEAE1] text-[#087A43] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-heading font-bold text-[16px] text-[#102A21] leading-snug">
                Tài liệu kỹ thuật
              </div>
              <p className="text-[13.5px] text-[#586B61] leading-snug mt-0.5">
                Kỹ thuật cây {workspace.cropName}
              </p>
            </div>
            <ArrowRight
              className="w-4 h-4 text-[#586B61] group-hover:text-[#087A43] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to={mapUrl}
            className="group min-h-[96px] rounded-[16px] bg-[#F2F7F4] hover:bg-[#EBF5FF] border border-[#E1EBE4] hover:border-[#3182CE] px-4 py-4 flex items-center gap-3.5 transition-all duration-200"
          >
            <span className="w-11 h-11 rounded-xl bg-white border border-[#DCEAE1] text-[#3182CE] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-heading font-bold text-[16px] text-[#102A21] leading-snug">
                Bản đồ vùng trồng
              </div>
              <p className="text-[13.5px] text-[#586B61] leading-snug mt-0.5">
                8 tỉnh, thành Nam Bộ
              </p>
            </div>
            <ArrowRight
              className="w-4 h-4 text-[#586B61] group-hover:text-[#3182CE] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to={outputSupportUrl}
            className="group min-h-[96px] rounded-[16px] bg-[#F2F7F4] hover:bg-[#FFF8EB] border border-[#E1EBE4] hover:border-[#EA8A28] px-4 py-4 flex items-center gap-3.5 transition-all duration-200"
          >
            <span className="w-11 h-11 rounded-xl bg-white border border-[#DCEAE1] text-[#EA8A28] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-heading font-bold text-[16px] text-[#102A21] leading-snug">
                Hỗ trợ đầu ra
              </div>
              <p className="text-[13.5px] text-[#586B61] leading-snug mt-0.5">
                Nguồn cung &amp; thu mua
              </p>
            </div>
            <ArrowRight
              className="w-4 h-4 text-[#586B61] group-hover:text-[#EA8A28] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            to={portalUrl}
            className="group min-h-[96px] rounded-[16px] bg-[#064E3B] hover:bg-[#087A43] border border-[#064E3B] px-4 py-4 flex items-center gap-3.5 text-white shadow-[0_4px_12px_rgba(6,78,59,0.14)] transition-all duration-200"
          >
            <span className="w-11 h-11 rounded-xl bg-white/15 text-[#DCFCE7] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-heading font-bold text-[16px] text-white leading-snug">
                {portalTitle}
              </div>
              <p className="text-[13.5px] text-[#CFE7D8] leading-snug mt-0.5">{portalSubtitle}</p>
            </div>
            <ArrowRight
              className="w-4 h-4 text-[#A7F3D0] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </Link>
        </div>
      </section>

      {/* Quick Calculator Dialog (Portal, max-w-760px) for the 5 calculator tools */}
      <QuickCalculatorDialog
        activeTool={activeDialogTool}
        cropName={workspace.cropName}
        hasVerifiedProfile={workspace.hasVerifiedProfile}
        onClose={handleCloseQuickDialog}
      />

      {/* Guest Login Notice Modal (shown ONLY when an unauthenticated user attempts to upload/paste an image) */}
      {guestAuthModalOpen && (!isAuthenticated || !user) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-meka-guest-auth-title"
          data-testid="public-meka-guest-auth-modal"
          onClick={() => setGuestAuthModalOpen(false)}
          className="fixed inset-0 z-[90] bg-stone-950/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-[#DCEAE1] shadow-2xl p-6 space-y-4 text-left"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#ECF8F0] text-[#087F5B] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <button
                type="button"
                onClick={() => setGuestAuthModalOpen(false)}
                aria-label="Đóng thông báo"
                className="w-8 h-8 rounded-lg hover:bg-stone-100 text-stone-500 hover:text-stone-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h3
                id="public-meka-guest-auth-title"
                className="font-heading font-extrabold text-[18px] text-[#063D2C] leading-snug"
              >
                Đăng nhập để nhận diện sâu bệnh bằng ảnh
              </h3>
              <p className="text-[14.5px] text-[#475569] leading-relaxed">
                Tính năng phân tích hình ảnh sâu bệnh và hỏi đáp kỹ thuật nông vụ (RAG) trên Meka AI dành cho tài khoản MEKAGREEN. Vui lòng đăng nhập để tiếp tục.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setGuestAuthModalOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-[14px] font-semibold cursor-pointer transition-colors"
              >
                Để sau
              </button>
              <Link
                to="/register"
                className="inline-flex items-center min-h-[40px] px-4 py-2 rounded-xl bg-[#ECF8F0] hover:bg-[#DCFCE7] border border-[#B5DAC4] text-[#063D2C] text-[14px] font-bold transition-colors"
              >
                Đăng ký
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#087F5B] hover:bg-[#063D2C] text-white text-[14px] font-bold transition-colors"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Đăng nhập</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PublicFarmingToolsHome
