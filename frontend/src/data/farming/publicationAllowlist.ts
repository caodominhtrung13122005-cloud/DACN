/**
 * MEKAGREEN Farming Solutions - Publication Allowlist
 *
 * Regional Scope Lock: SOUTHERN_VIETNAM_ONLY
 *
 * Controlled Publication Gate (Task B2-0):
 * An authoring record is eligible for compilation into the public distribution bundle
 * IF AND ONLY IF:
 * 1. Its ID is explicitly listed in this allowlist by the Human Owner.
 * 2. It has status === 'verified' in authoring data.
 * 3. It possesses valid reviewedBy and reviewedAt institutional credentials.
 *
 * STRICT INVARIANT:
 * By default, this allowlist is EMPTY. No records are approved for public distribution
 * until explicitly authorized by Human Owner decision.
 */
export interface PublicationAllowlist {
  cropIds: readonly string[]
  issueIds: readonly string[]
  updatedAt: string
  approvedBy: string | null
}

export const PUBLICATION_ALLOWLIST: PublicationAllowlist = {
  cropIds: [],
  issueIds: [],
  updatedAt: '2026-11-11T14:40:00Z',
  approvedBy: null,
}

