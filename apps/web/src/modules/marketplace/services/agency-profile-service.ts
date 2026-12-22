import { BaseService } from '@shared/lib/api/base-service'

import type { DirectoryPage, DirectoryQuery } from '../types/directory'
import { toDirectoryQueryParams } from '../utils/directory-query-params'

import type {
  AgencyProfileResponse,
  ListAgencyProfilesResponse,
  GetOwnAgencyProfileResponse,
  OwnAgencyProfileResponse,
  PublicAgencyProfile,
  RatedPublicAgencyProfile,
  SaveAgencyProfileRequest,
} from '../types/public-agency-profile'

export class AgencyProfileService extends BaseService {
  private readonly publicPath = '/marketplace/agencies'
  private readonly ownPath = '/marketplace/profiles/agency'

  list(query: DirectoryQuery): Promise<DirectoryPage<RatedPublicAgencyProfile>> {
    return this.http
      .get<ListAgencyProfilesResponse>(this.publicPath, {
        params: toDirectoryQueryParams(query),
      })
      .then(({ agencies, ...page }) => ({ items: agencies, ...page }))
  }

  getById(id: string): Promise<PublicAgencyProfile> {
    return this.http
      .get<AgencyProfileResponse>(`${this.publicPath}/${id}`)
      .then((data) => data.agency)
  }

  getOwn(): Promise<PublicAgencyProfile | null> {
    return this.http.get<GetOwnAgencyProfileResponse>(this.ownPath).then((data) => data.profile)
  }

  save(payload: SaveAgencyProfileRequest): Promise<PublicAgencyProfile> {
    return this.http
      .put<OwnAgencyProfileResponse>(this.ownPath, payload)
      .then((data) => data.profile)
  }

  publish(): Promise<PublicAgencyProfile> {
    return this.http
      .post<OwnAgencyProfileResponse>(`${this.ownPath}/publish`)
      .then((data) => data.profile)
  }

  unpublish(): Promise<PublicAgencyProfile> {
    return this.http
      .post<OwnAgencyProfileResponse>(`${this.ownPath}/unpublish`)
      .then((data) => data.profile)
  }
}

export const agencyProfileService = new AgencyProfileService()
