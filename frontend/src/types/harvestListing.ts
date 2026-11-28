import type { ListingStatus, QuantityDisplayState } from './status'

export interface FarmingLogEntry {
  date: string
  title: string
  description: string
}

export interface HarvestListing {
  id: string
  code: string
  cropName: string
  variety: string
  category: string
  status: ListingStatus
  quantityState: QuantityDisplayState

  // Quantities
  totalQuantityKg: number
  committedQuantityKg: number
  softReserveQuantityKg: number
  availableQuantityKg: number
  totalQuantityText: string
  committedQuantityText: string
  remainingQuantityText: string

  // Harvest Timeline
  expectedHarvestDate: string
  harvestDateText: string
  harvestWindowDays: number
  daysUntilHarvest: number
  packagingSpec: string

  // Location
  provinceCode: string
  provinceName: string
  locationText: string
  approximateCoordinates?: [number, number] | null
  isGpsPrivacyEnabled?: boolean
  areaHa: number
  season: string
  areaName: string
  productionUnitCode: string

  // Farmer / Cooperative Profile
  farmerName: string
  farmerType: 'INDIVIDUAL' | 'COOPERATIVE'
  farmerTypeText: string
  contactPerson: string
  phoneDisplay: string
  phoneHidden: string
  zaloPhone: string

  // Price
  referencePrice: string

  // Farming Standards & Logs
  farmingStandard: string
  farmingLogs: FarmingLogEntry[]
}

