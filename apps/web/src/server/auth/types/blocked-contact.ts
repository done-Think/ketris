export interface SendBlockedAccountMessageInput {
  contactToken: string
  subject: string
  message: string
}

export interface BlockedAccountMessageDetails {
  userName: string
  userEmail: string
  userRole: string
  tenantId: string
  tenantName: string
  tenantSlug: string
  subject: string
  message: string
}
