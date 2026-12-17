import pomeloPhoto from '../../assets/card-pomelo-daxanh.webp'
import durianPhoto from '../../assets/card-durian-ri6.webp'
import mangoPhoto from '../../assets/card-mango-hoaloc.webp'
import orangePhoto from '../../assets/card-orange-tambinh.webp'
import rambutanPhoto from '../../assets/about-farmer-rambutan.webp'
import ricePhoto from '../../assets/tools-rice-paddy-mekong.webp'
import coconutPhoto from '../../assets/tools-coconut-garden-bentre.webp'
import dragonFruitPhoto from '../../assets/tools-dragonfruit-orchard.jpg'
import pestInspectPhoto from '../../assets/tools-leaf-pest-inspection.webp'
import digitalFarmerPhoto from '../../assets/tools-farmer-digital-garden.webp'
import mapLandscapePhoto from '../../assets/marketplace-hero-orchard.webp'
import outputHandshakePhoto from '../../assets/about-partner-handshake.webp'
import type { ApiPublicCrop } from '../farming/types/apiContract'
import type { FarmingToolsWorkspaceState } from './workspaceState'

export interface HarvestMonthSpanInfo {
  singleMonth: string | null
  spansMultiple: boolean
  startMonth: string | null
  endMonth: string | null
}

/**
 * Matches both catalogSlug (`buoi`, `cam`, `dua`, `lua`) and publishedCropSlug
 * (`buoi-da-xanh`, `cam-sanh`, `dua-xiem`, `lua-nuoc`) so every verified crop with
 * dedicated photography always renders its exact matching image, while crops without
 * dedicated photos use a crop-neutral Southern Vietnam landscape photo.
 */
export function getCropPhotoAsset(
  catalogSlug: string,
  cropName: string,
  publishedSlug?: string
): { src: string; alt: string } {
  const candidates = [publishedSlug, catalogSlug].filter(Boolean) as string[]
  for (const slug of candidates) {
    switch (slug) {
      case 'buoi':
      case 'buoi-da-xanh':
        return { src: pomeloPhoto, alt: 'Vườn bưởi da xanh Nam Bộ' }
      case 'sau-rieng':
        return { src: durianPhoto, alt: 'Vườn sầu riêng Nam Bộ' }
      case 'xoai':
        return { src: mangoPhoto, alt: 'Vườn xoài Nam Bộ' }
      case 'cam':
      case 'cam-sanh':
        return { src: orangePhoto, alt: 'Vườn cam sành Nam Bộ' }
      case 'lua':
      case 'lua-nuoc':
        return { src: ricePhoto, alt: 'Cánh đồng lúa nước Đồng bằng sông Cửu Long' }
      case 'dua':
      case 'dua-xiem':
        return { src: coconutPhoto, alt: 'Vườn dừa xiêm Vĩnh Long Nam Bộ' }
      case 'chom-chom':
        return { src: rambutanPhoto, alt: 'Nhà vườn chăm sóc chôm chôm Nam Bộ' }
      case 'thanh-long':
        return { src: dragonFruitPhoto, alt: 'Vườn thanh long Nam Bộ' }
    }
  }
  return {
    src: mapLandscapePhoto,
    alt: `Vùng vườn canh tác ${cropName} tại Nam Bộ`,
  }
}

export const ECOSYSTEM_PHOTOS = {
  mapLandscape: mapLandscapePhoto,
  outputHandshake: outputHandshakePhoto,
  pestInspect: pestInspectPhoto,
  digitalFarmer: digitalFarmerPhoto,
} as const

export function getSingleHarvestMonth(
  startIso?: string | null,
  endIso?: string | null
): HarvestMonthSpanInfo {
  if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso)) {
    return { singleMonth: null, spansMultiple: false, startMonth: null, endMonth: null }
  }
  const startMonth = startIso.slice(0, 7)
  if (!endIso || !/^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
    return { singleMonth: startMonth, spansMultiple: false, startMonth, endMonth: startMonth }
  }
  const endMonth = endIso.slice(0, 7)
  if (startMonth === endMonth) {
    return { singleMonth: startMonth, spansMultiple: false, startMonth, endMonth }
  }
  return { singleMonth: null, spansMultiple: true, startMonth, endMonth }
}

export function buildCropLibraryUrl(
  workspace: Pick<FarmingToolsWorkspaceState, 'hasVerifiedProfile' | 'publishedCropSlug'>,
  tab: 'overview' | 'stages' | 'issues' | 'sources' = 'overview'
): string {
  if (workspace.hasVerifiedProfile && workspace.publishedCropSlug) {
    return `/farming-solutions/crops/${encodeURIComponent(workspace.publishedCropSlug)}?tab=${tab}`
  }
  if (workspace.publishedCropSlug) {
    return `/farming-solutions?crop=${encodeURIComponent(workspace.publishedCropSlug)}#knowledge-search`
  }
  return '/farming-solutions#knowledge-search'
}

export function buildMapFilterUrl(
  workspace: Pick<FarmingToolsWorkspaceState, 'hasVerifiedProfile' | 'cropName'>,
  publishedCrop: ApiPublicCrop | null,
  harvestInfo?: HarvestMonthSpanInfo | null
): string {
  const params = new URLSearchParams()
  if (workspace.hasVerifiedProfile && publishedCrop?.id) {
    params.set('crop_id', String(publishedCrop.id))
  } else if (workspace.cropName.trim()) {
    params.set('crop_name', workspace.cropName.trim())
  }
  if (harvestInfo?.singleMonth) {
    params.set('harvest_month', harvestInfo.singleMonth)
  }
  const qs = params.toString()
  return qs ? `/map?${qs}` : '/map'
}

export function buildOutputSupportUrl(
  workspace: Pick<FarmingToolsWorkspaceState, 'hasVerifiedProfile'>,
  publishedCrop: ApiPublicCrop | null,
  harvestInfo?: HarvestMonthSpanInfo | null
): string {
  const params = new URLSearchParams()
  if (workspace.hasVerifiedProfile && publishedCrop?.id) {
    params.set('crop_id', String(publishedCrop.id))
    if (publishedCrop.category?.key) {
      params.set('category', publishedCrop.category.key)
    }
  }
  if (harvestInfo?.singleMonth) {
    params.set('harvest_month', harvestInfo.singleMonth)
  }
  const qs = params.toString()
  return qs ? `/output-support?${qs}` : '/output-support'
}
