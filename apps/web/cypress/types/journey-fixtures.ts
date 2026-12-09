export interface JourneyEvidenceInput {
  tenantId: string
  contractId: string
  propertyId: string
}

export interface JourneyEvidence {
  tenant: { status: string; cnpj: string | null } | null
  userRoles: string[]
  property: { status: string; mediaCount: number; auditActions: string[] } | null
  opportunity: { status: string; activityTypes: string[] } | null
  contract: {
    status: string
    partyRoles: string[]
    signatureCount: number
    documentCount: number
    auditActions: string[]
  } | null
  charges: { id: string; type: string; status: string; amount: number; receiptCount: number }[]
  chargeAuditActions: string[]
  maintenance: { status: string; activityCount: number }[]
  agenda: { kind: string; status: string }[]
  faceCheckSessions: { status: string }[]
}
