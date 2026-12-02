import type { BadgeVariant } from '../../../components/ui'
import type { ApiApprovedHarvestSupply } from '../types/apiContract'

export function getSupplyStatusBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'AVAILABLE':
      return 'info'
    case 'PARTIALLY_COMMITTED':
      return 'warning'
    case 'FULLY_COMMITTED':
      return 'success'
    default:
      return 'neutral'
  }
}

export function canSubmitProposalForSupply(supply: ApiApprovedHarvestSupply): boolean {
  return (
    supply.can_submit_proposal ??
    (Number(supply.available_quantity_kg) > 0 &&
      (supply.status === 'AVAILABLE' || supply.status === 'PARTIALLY_COMMITTED'))
  )
}
