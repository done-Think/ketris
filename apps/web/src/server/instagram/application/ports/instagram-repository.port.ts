import type {
  InstagramActor,
  InstagramConnection,
  InstagramDeletionRequest,
  InstagramPublication,
  InstagramPublicationPatch,
  InstagramProperty,
  InstagramState,
  NewInstagramPublication,
} from '../../types/instagram'

export interface InstagramRepository {
  saveState(state: InstagramState): Promise<void>
  consumeState(
    hash: string,
    verifierHash: string,
    tenantId: string,
    actorId: string,
  ): Promise<boolean>
  actor(tenantId: string, userId: string): Promise<InstagramActor | null>
  connection(tenantId: string, userId: string): Promise<InstagramConnection | null>
  saveConnection(connection: InstagramConnection): Promise<void>
  refreshConnection(connection: InstagramConnection): Promise<boolean>
  disconnect(tenantId: string, userId: string): Promise<void>
  requestDeletion(userId: string): Promise<InstagramDeletionRequest>
  fenceDeletion(userId: string): Promise<void>
  holdsLease(job: InstagramPublication): Promise<boolean>
  deleteByOAuthUser(userId: string): Promise<void>
  claimDeletion(): Promise<InstagramDeletionRequest | null>
  completeDeletion(request: InstagramDeletionRequest): Promise<void>
  failDeletion(request: InstagramDeletionRequest, errorCode: string): Promise<void>
  releaseDeletion(request: InstagramDeletionRequest): Promise<void>
  deletionRequest(code: string): Promise<InstagramDeletionRequest | null>
  purgeCompletedDeletions(): Promise<void>
  expiringConnections(): Promise<InstagramConnection[]>
  recordRefreshAttempt(connection: InstagramConnection): Promise<void>
  property(tenantId: string, propertyId: string): Promise<InstagramProperty | null>
  enqueue(
    input: NewInstagramPublication,
    unavailableMediaId?: string,
  ): Promise<InstagramPublication>
  publications(
    tenantId: string,
    propertyId: string,
    userId: string,
  ): Promise<InstagramPublication[]>
  publication(id: string): Promise<InstagramPublication | null>
  claimPublicationCheck(job: InstagramPublication): Promise<InstagramPublication | null>
  finishPublicationCheck(
    job: InstagramPublication,
    errorCode: string | null,
    permalink: string | null,
  ): Promise<void>
  claim(id?: string): Promise<InstagramPublication | null>
  patch(job: InstagramPublication, patch: InstagramPublicationPatch): Promise<void>
  release(job: InstagramPublication): Promise<void>
  retry(tenantId: string, userId: string, id: string, requestId: string): Promise<boolean>
  cleanupStates(): Promise<void>
}
