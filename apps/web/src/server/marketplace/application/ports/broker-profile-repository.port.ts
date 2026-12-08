import type { DirectoryPage, DirectoryQuery } from '../../types/directory'
import type { BrokerProfile, BrokerProfileDraft } from '../../types/broker-profile'
import type { PublicProfileStatus } from '../../types/public-profile-status'

export interface BrokerProfileRepository {
  findPublishedById(userId: string): Promise<BrokerProfile | null>
  listPublished(query: DirectoryQuery): Promise<DirectoryPage<BrokerProfile>>
  findByUserId(userId: string): Promise<BrokerProfile | null>
  save(userId: string, draft: BrokerProfileDraft): Promise<BrokerProfile>
  setStatus(
    userId: string,
    status: PublicProfileStatus,
    publishedAt: Date | null,
  ): Promise<BrokerProfile | null>
}
