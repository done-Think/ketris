import type { AgencyProfile } from '../../types/agency-profile'
import type { DirectoryPage, DirectoryQuery, Rated } from '../../types/directory'
import type { AgencyProfileRepository } from '../ports/agency-profile-repository.port'
import type { PublicRatings } from '../ports/public-ratings.port'
import { listRatedDirectory } from '../rated-directory'

export class ListAgencyProfilesUseCase {
  constructor(
    private readonly agencyProfileRepository: AgencyProfileRepository,
    private readonly ratings: PublicRatings,
  ) {}

  execute(query: DirectoryQuery): Promise<DirectoryPage<Rated<AgencyProfile>>> {
    return listRatedDirectory(
      query,
      'AGENCY',
      this.agencyProfileRepository,
      this.ratings,
      (profile) => ({ id: profile.id, tenantId: profile.id }),
    )
  }
}
