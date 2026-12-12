import type { UserRole } from '@server/auth/domain/user.entity'
import type { InstagramPhotoCrop } from '@shared/contracts/instagram/photo-crop.types'

export type InstagramActor = { tenantId: string; id: string; role: UserRole }
export type InstagramConnection = {
  tenantId: string
  accountId: string
  oauthUserId: string
  username: string
  encryptedToken: string
  expiresAt: Date
  refreshedAt: Date
  revision: string
  connectedBy: string
}
export type InstagramState = {
  hash: string
  tenantId: string
  actorId: string
  verifierHash: string
  expiresAt: Date
}
export type InstagramStatus =
  | 'QUEUED'
  | 'PREPARING'
  | 'READY'
  | 'PUBLISHING'
  | 'VERIFYING'
  | 'PUBLISHED'
  | 'FAILED'
  | 'BLOCKED'
  | 'CANCELLED'
export type InstagramPublication = {
  id: string
  tenantId: string
  propertyId: string
  accountId: string
  oauthUserId: string
  connectionRevision: string
  requestedBy: string
  dedupeKey: string
  requestId: string | null
  caption: string
  imageUrls: string[]
  imageCrops?: InstagramPhotoCrop[]
  preparedKeys: string[]
  status: InstagramStatus
  containerId: string | null
  mediaId: string | null
  permalink: string | null
  lastErrorCode: string | null
  attempts: number
  leaseToken: string | null
  createdAt: Date
}
export type NewInstagramPublication = Pick<
  InstagramPublication,
  | 'tenantId'
  | 'propertyId'
  | 'accountId'
  | 'oauthUserId'
  | 'connectionRevision'
  | 'requestedBy'
  | 'dedupeKey'
  | 'caption'
  | 'imageUrls'
  | 'imageCrops'
> & { requestId: string }
export type QueueInstagramPublicationInput = {
  caption: string
  imageUrls: string[]
  imageCrops?: InstagramPhotoCrop[]
  requestId: string
}
export type InstagramPublicationPatch = Partial<
  Pick<
    InstagramPublication,
    'status' | 'containerId' | 'mediaId' | 'permalink' | 'lastErrorCode' | 'preparedKeys'
  >
> & { nextAttemptAt?: Date }
export type InstagramProperty = {
  id: string
  tenantId: string
  responsibleId: string
  ownerId: string | null
  status: string
  mediaUrls: string[]
}
export type InstagramDeletionRequest = {
  code: string
  oauthUserId: string | null
  preparedKeys: string[]
  prefixes: string[]
  status: 'PENDING' | 'COMPLETED'
  sweepAfter: Date
  leaseToken: string | null
  createdAt: Date
  completedAt: Date | null
}
export type InstagramDeletionStatus = {
  code: string
  status: 'pending' | 'completed'
  requestedAt: Date | null
  completedAt: Date | null
}
export type InstagramDeletionSweepResult = { completed: number; failed: number }
export type InstagramToken = { accessToken: string; expiresIn: number }
export type InstagramIdentity = { accountId: string; oauthUserId: string; username: string }
export type InstagramMaintenanceResult = {
  processed: number
  refreshed: number
  refreshFailures: number
}
export type InstagramProviderFailure = {
  status?: number
  type?: string
  code?: number
  subcode?: number
  transient?: boolean
  network?: string
}
export type InstagramConfig = {
  appId: string
  appSecret: string
  redirectUri: string
  graphVersion: string
  mediaOrigin: string
  encryptionKey: Buffer
}
// How long one worker run keeps polling Meta while it still processes the photos.
export type InstagramProcessOptions = { waitForMediaMs?: number }
