export type ProposalStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED'

export type ProposalInitiator = 'BUYER' | 'FARMER'

export type ProposalPickupMethod = 'AT_FARM' | 'AT_COLLECTION_POINT'

export type AgreementStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'

export type ContactChannelType = 'PHONE' | 'ZALO' | 'FACEBOOK'

export interface ProposalListingSummary {
  id: number
  code: string
  trace_code: string
  crop_name: string | null
  variety: string | null
  category: string | null
  expected_quantity_kg: string
  reserved_quantity_kg: string
  committed_quantity_kg: string
  available_quantity_kg: string
  expected_harvest_date: string | null
  packaging_spec: string
  reference_price: string | null
  status: string
  moderation_status: string
  location: {
    province_code: string | null
    province_name: string | null
    commune_code: string | null
    commune_name: string | null
    is_gps_public: boolean
    display_latitude: number | string | null
    display_longitude: number | string | null
  }
}

export interface ProposalAgreementSummary {
  id: number
  code: string
  status: AgreementStatus
  farmer_confirmed_at: string | null
  buyer_confirmed_at: string | null
  confirmed_at: string | null
}

export interface ProposalBuyerDemandSummary {
  id: number
  code: string
  title: string
  crop_name: string | null
  variety: string | null
  required_quantity_kg: string
  reference_price: string | null
  needed_from_date: string | null
  needed_to_date: string | null
  status: string
  province_name: string | null
  commune_name: string | null
}

export interface ApiPurchaseProposal {
  id: number
  listing_id: number
  buyer_demand_id?: number | null
  buyer_id: number
  farmer_id: number
  initiated_by?: ProposalInitiator
  proposed_quantity_kg: string
  proposed_price: string
  pickup_date: string
  pickup_method: ProposalPickupMethod
  note: string | null
  status: ProposalStatus
  decision_reason: string | null
  expired_reason: string | null
  responded_at: string | null
  created_at: string | null
  updated_at: string | null
  can_accept_now: boolean
  temporarily_blocked_by_reserve: boolean
  listing_summary: ProposalListingSummary | null
  farmer_summary: {
    farm_name: string
    farming_standard: string | null
  }
  buyer_summary: {
    company_name: string
    buyer_type: string | null
  }
  buyer_demand_summary?: ProposalBuyerDemandSummary | null
  agreement_summary: ProposalAgreementSummary | null
}

export interface AgreementListingSummary {
  id: number
  code: string
  expected_quantity_kg: string
  reserved_quantity_kg: string
  committed_quantity_kg: string
  available_quantity_kg: string
  status: string
  location: {
    province_code: string | null
    province_name: string | null
    commune_code: string | null
    commune_name: string | null
    is_gps_public: boolean
    display_latitude: number | string | null
    display_longitude: number | string | null
  }
}

export interface ApiProcurementAgreement {
  id: number
  code: string
  proposal_id: number
  listing_id: number
  farmer_id: number
  buyer_id: number
  agreed_crop_name: string
  agreed_variety: string
  agreed_quantity_kg: string
  agreed_price: string
  agreed_pickup_date: string
  agreed_pickup_method: string
  agreed_packaging: string
  agreed_notes: string | null
  farmer_confirmed_at: string | null
  buyer_confirmed_at: string | null
  confirmed_at: string | null
  farmer_completed_at: string | null
  buyer_completed_at: string | null
  completed_at: string | null
  completed_by_user_id: number | null
  status: AgreementStatus
  cancelled_by: 'FARMER' | 'BUYER' | 'SYSTEM' | null
  cancelled_by_user_id: number | null
  cancellation_reason: string | null
  cancellation_note: string | null
  cancelled_at: string | null
  can_access_contact: boolean
  disclaimer: string
  created_at: string | null
  updated_at: string | null
  listing_summary: AgreementListingSummary | null
  farmer_summary: {
    farm_name: string
    farming_standard: string | null
  }
  buyer_summary: {
    company_name: string
    buyer_type: string | null
  }
}

export interface ApiAgreementContactPayload {
  agreement_id: number
  agreement_code: string
  listing_id: number
  counterparty_role: 'FARMER' | 'BUYER'
  display_name: string
  contact_person: string
  contact: {
    phone: string | null
    zalo_phone: string | null
    facebook_url: string | null
    email: string | null
  }
  logged_channels: ContactChannelType[]
  accessed_at: string
}

export interface ApiContactAccessLog {
  id: number
  user_id: number
  actor_name: string | null
  actor_role: 'FARMER' | 'BUYER' | 'ADMIN' | null
  harvest_listing_id: number
  contact_type: ContactChannelType
  ip_address: string | null
  accessed_at: string | null
}

export interface CreatePurchaseProposalPayload {
  listing_id: number
  proposed_quantity_kg: string | number
  proposed_price: string
  pickup_date: string
  pickup_method: ProposalPickupMethod
  note?: string | null
}

export interface CreateFarmerProposalPayload {
  buyer_demand_id: number
  listing_id: number
  proposed_quantity_kg: string | number
  proposed_price: string
  pickup_date: string
  pickup_method: ProposalPickupMethod
  note?: string | null
}

import type { ApiApprovedHarvestSupply } from '../features/farming/types/apiContract'

export interface ApiBuyerDashboardData {
  demands: {
    total: number
    open: number
    pending_moderation: number
    approved_open: number
    rejected: number
    closed_or_cancelled?: number
  }
  proposals: {
    total: number
    pending: number
    accepted: number
    rejected: number
    withdrawn: number
    expired: number
  }
  agreements: {
    total: number
    pending_confirmation: number
    confirmed: number
    completed: number
    cancelled: number
    active_count: number
    total_committed_quantity_kg: string
    confirmed_committed_quantity_kg?: string
    completed_quantity_kg?: string
    total_reserved_quantity_kg: string
  }
  saved_listings_count?: number
  action_required?: {
    pending_proposals: number
    agreements_waiting_my_confirm: number
    upcoming_pickups_7d: number
  }
  has_activity?: boolean
  featured_supplies?: Array<ApiApprovedHarvestSupply & { is_saved?: boolean }>
  upcoming_pickups?: ApiProcurementAgreement[]
  recent_proposals: ApiPurchaseProposal[]
  recent_agreements: ApiProcurementAgreement[]
}
