import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../features/auth'
import {
  cropLibraryService,
  type PublicCropDetailApiResponse,
} from '../../services/api/cropLibraryService'
import { farmerPortalService } from '../../services/api/farmerPortalService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { ApiPublicCrop } from '../../features/farming/types/apiContract'
import type { FarmerDashboardData } from '../../types/farmerPortal'
import type { ProductionArea } from '../../types/productionArea'
import type { SouthernAreaUnit } from '../../features/farming-tools/calculators'
import {
  buildUnifiedCropDirectory,
  findUnifiedCropBySlug,
  type UnifiedCropDirectoryItem,
} from '../../features/farming-tools/cropDirectoryBridge'
import {
  createInitialWorkspaceState,
  deriveWorkspaceOverview,
  readPersistedCropSlug,
  reevaluateWorkspaceCondition,
  resolvePreferredCropSlug,
  selectWorkspaceCrop,
  switchWorkspaceAreaUnit,
  switchWorkspaceProductionArea,
  updateWorkspaceArea,
  updateWorkspaceCondition,
  updateWorkspaceDimensions,
  updateWorkspaceSeasonDraft,
  updateWorkspaceSpacing,
  writePersistedCropSlug,
  type FarmingToolsWorkspaceState,
  type WorkspaceConditionAreaSnapshot,
  type WorkspaceConditionInput,
  type WorkspaceSeasonDraft,
} from '../../features/farming-tools/workspaceState'
import {
  FarmingToolsBanner,
  type FarmingToolKey,
} from '../../features/farming-tools/components/FarmingToolsBanner'
import { FarmingToolsHubOverview } from '../../features/farming-tools/components/FarmingToolsHubOverview'
import { FarmingToolsWorkspaceToolbar } from '../../features/farming-tools/components/FarmingToolsWorkspaceToolbar'
import { CropVisualPickerModal } from '../../features/farming-tools/components/CropVisualPicker'
import { PlantingDesignModule } from '../../features/farming-tools/components/PlantingDesignModule'
import { SeasonPlannerModule } from '../../features/farming-tools/components/SeasonPlannerModule'
import { ConditionCheckModule } from '../../features/farming-tools/components/ConditionCheckModule'

function resolveToolFromQuery(rawTool: string | null): FarmingToolKey | null {
  if (!rawTool) return null
  const normalized = rawTool.trim().toLowerCase()
  if (normalized === 'design' || normalized === 'area' || normalized === 'seed') return 'design'
  if (normalized === 'season') return 'season'
  if (normalized === 'condition' || normalized === 'salinity') return 'condition'
  return null
}

function resolveInitialWorkspace(
  rawCropSlug: string | null,
  usePersistedFallback = true
): FarmingToolsWorkspaceState {
  const initialDir = buildUnifiedCropDirectory()
  const base = createInitialWorkspaceState(initialDir)
  const storedSlug = usePersistedFallback ? readPersistedCropSlug() : null
  const preferredSlug = resolvePreferredCropSlug(initialDir, rawCropSlug, storedSlug)
  if (!preferredSlug) return base
  return selectWorkspaceCrop(base, preferredSlug, initialDir)
}

export function FarmingToolsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isAuthenticated } = useAuth()

  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const isBuyer = isAuthenticated && user?.role === 'BUYER'
  const activeUserKey = isAuthenticated && user ? `${user.role}:${user.id}` : 'guest'
  const activeTool = resolveToolFromQuery(searchParams.get('tool'))
  const urlCropSlug = searchParams.get('crop')

  // Published MySQL crops & detail cache for GĐ7.4 growth_stages
  const [publishedCrops, setPublishedCrops] = useState<ApiPublicCrop[]>([])
  const [cropDetailsCache, setCropDetailsCache] = useState<
    Record<string, PublicCropDetailApiResponse>
  >({})
  const [failedDetailSlugs, setFailedDetailSlugs] = useState<Record<string, boolean>>({})
  const [farmerAreas, setFarmerAreas] = useState<ProductionArea[]>([])
  const [selectedFarmerAreaId, setSelectedFarmerAreaId] = useState<string>('')
  const [farmerDashboardState, setFarmerDashboardState] = useState<{
    userKey: string | null
    data: FarmerDashboardData | null
    error: boolean
  }>({ userKey: null, data: null, error: false })
  const areaConditionCacheRef = useRef<Record<string, WorkspaceConditionAreaSnapshot>>({})
  const previousUserKeyRef = useRef<string>(activeUserKey)

  const cropDirectory = useMemo(
    () => buildUnifiedCropDirectory(publishedCrops.map((c) => c.slug)),
    [publishedCrops]
  )

  const [workspace, setWorkspace] = useState<FarmingToolsWorkspaceState>(() =>
    resolveInitialWorkspace(urlCropSlug, true)
  )
  const [syncedUrlCrop, setSyncedUrlCrop] = useState<string | null>(urlCropSlug)
  const [isCropPickerOpen, setIsCropPickerOpen] = useState<boolean>(false)

  // Adjust workspace cleanly during render when URL `?crop=` changes externally (React 19 pattern)
  if (urlCropSlug !== syncedUrlCrop) {
    setSyncedUrlCrop(urlCropSlug)
    if (urlCropSlug) {
      const matched = findUnifiedCropBySlug(cropDirectory, urlCropSlug.trim().toLowerCase())
      if (matched && workspace.catalogCropSlug !== matched.catalogSlug) {
        setWorkspace((prev) => selectWorkspaceCrop(prev, matched.catalogSlug, cropDirectory))
      }
    }
  }

  // Persist URL `?crop=` side-effect into localStorage when valid
  useEffect(() => {
    if (!urlCropSlug) return
    const matched = findUnifiedCropBySlug(cropDirectory, urlCropSlug.trim().toLowerCase())
    if (matched) {
      writePersistedCropSlug(matched.catalogSlug)
    }
  }, [urlCropSlug, cropDirectory])

  // Strictly isolate Farmer workspace on account switch or logout (zero cross-account / Guest leak)
  useEffect(() => {
    if (previousUserKeyRef.current !== activeUserKey) {
      previousUserKeyRef.current = activeUserKey
      areaConditionCacheRef.current = {}
      setFarmerAreas([])
      setSelectedFarmerAreaId('')
      setWorkspace(resolveInitialWorkspace(urlCropSlug, false))
    }
  }, [activeUserKey, urlCropSlug])

  const workspaceOverview = useMemo(() => deriveWorkspaceOverview(workspace), [workspace])

  const syncUrlParams = (tool: FarmingToolKey | null, cropSlug: string) => {
    const next = new URLSearchParams()
    if (tool) next.set('tool', tool)
    if (cropSlug) next.set('crop', cropSlug)
    setSearchParams(next)
  }

  const handleSelectTool = (tool: FarmingToolKey | null) => {
    syncUrlParams(tool, workspace.catalogCropSlug)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSelectSharedCrop = (item: UnifiedCropDirectoryItem) => {
    writePersistedCropSlug(item.catalogSlug)
    setWorkspace((prev) => selectWorkspaceCrop(prev, item.catalogSlug, cropDirectory))
    syncUrlParams(activeTool, item.catalogSlug)
  }

  const handleSelectFarmerArea = (nextAreaId: string, syncAreaDimensions = false) => {
    setSelectedFarmerAreaId(nextAreaId)
    const matchedArea = farmerAreas.find((a) => String(a.id) === nextAreaId) ?? null
    const areaDimensions =
      syncAreaDimensions && matchedArea
        ? {
            areaInput: String(matchedArea.area_value),
            areaUnit: (matchedArea.area_unit === 'm2' ? 'm2' : 'ha') as SouthernAreaUnit,
          }
        : null

    setWorkspace((prev) => {
      const { nextState, nextCache } = switchWorkspaceProductionArea(
        prev,
        nextAreaId,
        matchedArea?.name ?? null,
        areaConditionCacheRef.current,
        areaDimensions
      )
      areaConditionCacheRef.current = nextCache
      return nextState
    })
  }

  const handleUpdateCondition = (patch: Partial<WorkspaceConditionInput>) => {
    setWorkspace((prev) => updateWorkspaceCondition(prev, patch))
  }

  const handleReevaluateCondition = () => {
    setWorkspace((prev) => reevaluateWorkspaceCondition(prev))
  }

  const handleUpdateSeasonDraft = (patch: Partial<WorkspaceSeasonDraft>) => {
    setWorkspace((prev) => updateWorkspaceSeasonDraft(prev, patch))
  }

  // Load published MySQL crops
  useEffect(() => {
    let active = true
    cropLibraryService
      .getPublicCrops({ per_page: 50 })
      .then((crops) => {
        if (active) setPublishedCrops(crops)
      })
      .catch(() => {
        if (active) setPublishedCrops([])
      })
    return () => {
      active = false
    }
  }, [])

  // Load MySQL crop growth_stages when Season Planner is open on a verified crop
  useEffect(() => {
    const slug = workspace.publishedCropSlug
    if (
      activeTool !== 'season' ||
      !workspace.hasVerifiedProfile ||
      !slug ||
      cropDetailsCache[slug] ||
      failedDetailSlugs[slug]
    ) {
      return
    }
    let active = true
    cropLibraryService
      .getPublicCropDetail(slug)
      .then((detail) => {
        if (!active) return
        if (detail) {
          setCropDetailsCache((prev) => ({ ...prev, [slug]: detail }))
        } else {
          setFailedDetailSlugs((prev) => ({ ...prev, [slug]: true }))
        }
      })
      .catch(() => {
        if (active) setFailedDetailSlugs((prev) => ({ ...prev, [slug]: true }))
      })
    return () => {
      active = false
    }
  }, [
    activeTool,
    workspace.publishedCropSlug,
    workspace.hasVerifiedProfile,
    cropDetailsCache,
    failedDetailSlugs,
  ])

  // Load Farmer production areas & dashboard summary ONLY when authenticated as FARMER
  useEffect(() => {
    if (!isFarmer) return
    let active = true

    productionAreaService
      .getProductionAreas(1, 30)
      .then((res) => {
        if (active) setFarmerAreas(res.data || [])
      })
      .catch(() => {
        if (active) setFarmerAreas([])
      })

    farmerPortalService
      .getDashboard()
      .then((data) => {
        if (active) {
          setFarmerDashboardState({ userKey: activeUserKey, data, error: false })
        }
      })
      .catch(() => {
        if (active) {
          setFarmerDashboardState({ userKey: activeUserKey, data: null, error: true })
        }
      })

    return () => {
      active = false
    }
  }, [isFarmer, activeUserKey])

  const visibleFarmerAreas = isFarmer ? farmerAreas : []
  const isCurrentFarmerDashboard = isFarmer && farmerDashboardState.userKey === activeUserKey
  const visibleFarmerDashboard = isCurrentFarmerDashboard ? farmerDashboardState.data : null
  const visibleFarmerDashboardLoading = isFarmer && !isCurrentFarmerDashboard
  const visibleFarmerDashboardError = isCurrentFarmerDashboard && farmerDashboardState.error
  const selectedPublishedCrop = useMemo(
    () =>
      workspace.hasVerifiedProfile
        ? publishedCrops.find((c) => c.slug === workspace.publishedCropSlug) ?? null
        : null,
    [publishedCrops, workspace.hasVerifiedProfile, workspace.publishedCropSlug]
  )
  const selectedCropDetail = workspace.hasVerifiedProfile
    ? cropDetailsCache[workspace.publishedCropSlug] ?? null
    : null
  const isLoadingStages =
    activeTool === 'season' &&
    workspace.hasVerifiedProfile &&
    Boolean(workspace.publishedCropSlug) &&
    !selectedCropDetail &&
    !failedDetailSlugs[workspace.publishedCropSlug]

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] pt-5 pb-24 sm:pt-6 text-stone-900">
      <div className="max-w-7xl xl:max-w-[1260px] mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* 1. Hub Hero Banner OR Flat Tool Navigation Bar */}
        {activeTool === null ? (
          <FarmingToolsBanner
            cropName={workspace.cropName}
            hasVerifiedProfile={workspace.hasVerifiedProfile}
            isFarmer={isFarmer}
            isBuyer={isBuyer}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
            onScrollToTools={() => {
              document
                .getElementById('hub-core-tools')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          />
        ) : (
          <FarmingToolsWorkspaceToolbar
            activeTool={activeTool}
            overview={workspaceOverview}
            activeAreaName={workspace.activeAreaName}
            cropName={workspace.cropName}
            onBackToOverview={() => handleSelectTool(null)}
            onSelectTool={(tool) => handleSelectTool(tool)}
          />
        )}

        {/* 2. Hub Overview */}
        {activeTool === null && (
          <FarmingToolsHubOverview
            user={user}
            isAuthenticated={isAuthenticated}
            cropDirectory={cropDirectory}
            workspace={workspace}
            workspaceOverview={workspaceOverview}
            selectedPublishedCrop={selectedPublishedCrop}
            farmerDashboard={visibleFarmerDashboard}
            farmerDashboardLoading={visibleFarmerDashboardLoading}
            farmerDashboardError={visibleFarmerDashboardError}
            onSelectTool={(tool) => handleSelectTool(tool)}
            onSelectCropOnHub={handleSelectSharedCrop}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
          />
        )}

        {/* 3. Tool 1: Soil & Water Condition Check + Meka AI (GĐ7.5) */}
        {activeTool === 'condition' && (
          <ConditionCheckModule
            workspace={workspace}
            selectedPublishedCrop={selectedPublishedCrop}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
            onNavigateTool={(tool) => handleSelectTool(tool)}
            onUpdateCondition={handleUpdateCondition}
            onReevaluateCondition={handleReevaluateCondition}
            isFarmer={isFarmer}
            farmerAreas={visibleFarmerAreas}
            selectedFarmerAreaId={selectedFarmerAreaId}
            onSelectFarmerArea={(areaId) => handleSelectFarmerArea(areaId, false)}
          />
        )}

        {/* 4. Tool 2: Planting Design (GĐ7.3c) */}
        {activeTool === 'design' && (
          <PlantingDesignModule
            workspace={workspace}
            overview={workspaceOverview}
            selectedPublishedCrop={selectedPublishedCrop}
            cropDirectory={cropDirectory}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
            onSelectCrop={handleSelectSharedCrop}
            onUpdateArea={(areaInput: string, areaUnit: SouthernAreaUnit) =>
              setWorkspace((prev) => updateWorkspaceArea(prev, areaInput, areaUnit))
            }
            onSwitchAreaUnit={(nextUnit: SouthernAreaUnit) =>
              setWorkspace((prev) => switchWorkspaceAreaUnit(prev, nextUnit))
            }
            onUpdateDimensions={(lengthM: string, widthM: string) =>
              setWorkspace((prev) => updateWorkspaceDimensions(prev, lengthM, widthM))
            }
            onPatchDesign={(patch) =>
              setWorkspace((prev) => updateWorkspaceSpacing(prev, patch))
            }
            onNavigateTool={(tool) => handleSelectTool(tool)}
            isFarmer={isFarmer}
            isBuyer={isBuyer}
            farmerAreas={visibleFarmerAreas}
            selectedFarmerAreaId={selectedFarmerAreaId}
            onSelectFarmerAreaId={(areaId) => handleSelectFarmerArea(areaId, true)}
          />
        )}

        {/* 5. Tool 3: Season Planner (GĐ7.4 + P3-04 Farmer Area Selector) */}
        {activeTool === 'season' && (
          <SeasonPlannerModule
            workspace={workspace}
            overview={workspaceOverview}
            selectedPublishedCrop={selectedPublishedCrop}
            selectedCropDetail={selectedCropDetail}
            isLoadingStages={isLoadingStages}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
            onNavigateTool={(tool) => handleSelectTool(tool)}
            onUpdateSeasonDraft={handleUpdateSeasonDraft}
            isFarmer={isFarmer}
            isBuyer={isBuyer}
            farmerAreas={visibleFarmerAreas}
            selectedFarmerAreaId={selectedFarmerAreaId}
            onSelectFarmerAreaId={(areaId) => handleSelectFarmerArea(areaId, false)}
          />
        )}
      </div>

      {/* Shared 52-Crop Visual Picker Modal */}
      <CropVisualPickerModal
        isOpen={isCropPickerOpen}
        onClose={() => setIsCropPickerOpen(false)}
        directory={cropDirectory}
        selectedCatalogSlug={workspace.catalogCropSlug}
        onSelectCrop={handleSelectSharedCrop}
      />
    </div>
  )
}

export default FarmingToolsPage
