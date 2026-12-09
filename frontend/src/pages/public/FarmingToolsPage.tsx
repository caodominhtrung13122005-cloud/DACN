import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../features/auth'
import {
  cropLibraryService,
  type PublicCropDetailApiResponse,
} from '../../services/api/cropLibraryService'
import { productionAreaService } from '../../services/api/productionAreaService'
import type { ApiPublicCrop } from '../../features/farming/types/apiContract'
import type { ProductionArea } from '../../types/productionArea'
import type { SouthernAreaUnit } from '../../features/farming-tools/calculators'
import {
  buildUnifiedCropDirectory,
  type UnifiedCropDirectoryItem,
} from '../../features/farming-tools/cropDirectoryBridge'
import {
  createInitialWorkspaceState,
  selectWorkspaceCrop,
  switchWorkspaceAreaUnit,
  updateWorkspaceArea,
  updateWorkspaceDimensions,
  updateWorkspaceSpacing,
  type FarmingToolsWorkspaceState,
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

export function FarmingToolsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isAuthenticated } = useAuth()

  const isFarmer = isAuthenticated && user?.role === 'FARMER'
  const isBuyer = isAuthenticated && user?.role === 'BUYER'
  const activeTool = resolveToolFromQuery(searchParams.get('tool'))

  // Published MySQL crops & detail cache for GĐ7.4 growth_stages
  const [publishedCrops, setPublishedCrops] = useState<ApiPublicCrop[]>([])
  const [cropDetailsCache, setCropDetailsCache] = useState<
    Record<string, PublicCropDetailApiResponse>
  >({})
  const [failedDetailSlugs, setFailedDetailSlugs] = useState<Record<string, boolean>>({})
  const [farmerAreas, setFarmerAreas] = useState<ProductionArea[]>([])
  const [selectedFarmerAreaId, setSelectedFarmerAreaId] = useState<string>('')

  const cropDirectory = useMemo(
    () => buildUnifiedCropDirectory(publishedCrops.map((c) => c.slug)),
    [publishedCrops]
  )

  const [workspace, setWorkspace] = useState<FarmingToolsWorkspaceState>(() =>
    createInitialWorkspaceState(buildUnifiedCropDirectory())
  )
  const [isCropPickerOpen, setIsCropPickerOpen] = useState<boolean>(false)

  const handleSelectTool = (tool: FarmingToolKey | null) => {
    if (!tool) {
      setSearchParams({})
    } else {
      setSearchParams({ tool })
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSelectSharedCrop = (item: UnifiedCropDirectoryItem) => {
    setWorkspace((prev) => selectWorkspaceCrop(prev, item.catalogSlug, cropDirectory))
  }

  const handleQuickPickFromHub = (item: UnifiedCropDirectoryItem) => {
    handleSelectSharedCrop(item)
    handleSelectTool('design')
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

  // Load Farmer production areas ONLY when authenticated as FARMER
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
    return () => {
      active = false
    }
  }, [isFarmer])

  const visibleFarmerAreas = isFarmer ? farmerAreas : []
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
        {/* 1. Preserved Hub Banner OR Flat Tool Navigation Bar */}
        {activeTool === null ? (
          <FarmingToolsBanner />
        ) : (
          <FarmingToolsWorkspaceToolbar
            activeTool={activeTool}
            onBackToOverview={() => handleSelectTool(null)}
            onSelectTool={(tool) => handleSelectTool(tool)}
          />
        )}

        {/* 2. Hub Overview (Preserved Unchanged) */}
        {activeTool === null && (
          <FarmingToolsHubOverview
            user={user}
            isAuthenticated={isAuthenticated}
            cropDirectory={cropDirectory}
            selectedCatalogSlug={workspace.catalogCropSlug}
            onSelectTool={(tool) => handleSelectTool(tool)}
            onQuickPickCrop={handleQuickPickFromHub}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
          />
        )}

        {/* 3. Tool 1: Planting Design (GĐ7.3c) */}
        {activeTool === 'design' && (
          <PlantingDesignModule
            workspace={workspace}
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
            onSelectFarmerAreaId={setSelectedFarmerAreaId}
          />
        )}

        {/* 4. Tool 2: Season Planner (GĐ7.4) */}
        {activeTool === 'season' && (
          <SeasonPlannerModule
            key={workspace.catalogCropSlug}
            workspace={workspace}
            selectedCropDetail={selectedCropDetail}
            isLoadingStages={isLoadingStages}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
            onNavigateTool={(tool) => handleSelectTool(tool)}
            isFarmer={isFarmer}
            isBuyer={isBuyer}
            selectedFarmerAreaId={selectedFarmerAreaId}
          />
        )}

        {/* 5. Tool 3: Soil & Water Condition Check + Meka AI (GĐ7.5) */}
        {activeTool === 'condition' && (
          <ConditionCheckModule
            key={workspace.catalogCropSlug}
            workspace={workspace}
            onOpenCropPicker={() => setIsCropPickerOpen(true)}
            onNavigateTool={(tool) => handleSelectTool(tool)}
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
