import type { DirectoryEntryKey, DirectoryPage, DirectoryQuery } from '../../types/directory'
import type { AgencyProfile, AgencyProfileDraft } from '../../types/agency-profile'
import type { PublicProfileStatus } from '../../types/public-profile-status'

export interface AgencyProfileRepository {
  findForEditor(tenantId: string, actorId: string): Promise<AgencyProfile | null>
  findPublishedById(tenantId: string): Promise<AgencyProfile | null>
  findPublishedBySlug(slug: string, creci: string): Promise<AgencyProfile | null>
  listPublished(query: DirectoryQuery): Promise<DirectoryPage<AgencyProfile>>
  listPublishedKeys(q: string | undefined): Promise<DirectoryEntryKey[]>
  findPublishedByIds(ids: string[]): Promise<AgencyProfile[]>
  findByTenantId(tenantId: string): Promise<AgencyProfile | null>
  save(tenantId: string, draft: AgencyProfileDraft, actorId?: string): Promise<AgencyProfile>
  setStatus(
    tenantId: string,
    status: PublicProfileStatus,
    publishedAt: Date | null,
    actorId?: string,
  ): Promise<AgencyProfile | null>
}
