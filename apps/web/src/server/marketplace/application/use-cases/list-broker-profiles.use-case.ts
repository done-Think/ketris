import { toPublicBrokerProfile } from '../../domain/broker-profile.entity'
import type { PublicBrokerProfile } from '../../types/broker-profile'
import type { DirectoryPage, DirectoryQuery, Rated } from '../../types/directory'
import type { BrokerProfileRepository } from '../ports/broker-profile-repository.port'
import type { PublicRatings } from '../ports/public-ratings.port'
import { listRatedDirectory } from '../rated-directory'

export class ListBrokerProfilesUseCase {
  constructor(
    private readonly brokerProfileRepository: BrokerProfileRepository,
    private readonly ratings: PublicRatings,
  ) {}

  async execute(query: DirectoryQuery): Promise<DirectoryPage<Rated<PublicBrokerProfile>>> {
    const result = await listRatedDirectory(
      query,
      'BROKER',
      this.brokerProfileRepository,
      this.ratings,
      (profile) => ({ id: profile.id, tenantId: profile.tenantId }),
    )

    return {
      ...result,
      items: result.items.map((item) => ({ ...toPublicBrokerProfile(item), rating: item.rating })),
    }
  }
}
