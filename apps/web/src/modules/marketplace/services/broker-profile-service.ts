import { BaseService } from '@shared/lib/api/base-service'

import type { DirectoryPage, DirectoryQuery } from '../types/directory'
import { toDirectoryQueryParams } from '../utils/directory-query-params'

import type {
  BrokerProfileResponse,
  ListBrokerProfilesResponse,
  GetOwnBrokerProfileResponse,
  OwnBrokerProfileResponse,
  PublicBrokerProfile,
  RatedPublicBrokerProfile,
  SaveBrokerProfileRequest,
} from '../types/public-broker-profile'

export class BrokerProfileService extends BaseService {
  private readonly publicPath = '/marketplace/brokers'
  private readonly ownPath = '/marketplace/profiles/broker'

  list(query: DirectoryQuery): Promise<DirectoryPage<RatedPublicBrokerProfile>> {
    return this.http
      .get<ListBrokerProfilesResponse>(this.publicPath, {
        params: toDirectoryQueryParams(query),
      })
      .then(({ brokers, ...page }) => ({ items: brokers, ...page }))
  }

  getById(id: string): Promise<PublicBrokerProfile> {
    return this.http
      .get<BrokerProfileResponse>(`${this.publicPath}/${id}`)
      .then((data) => data.broker)
  }

  getOwn(): Promise<PublicBrokerProfile | null> {
    return this.http.get<GetOwnBrokerProfileResponse>(this.ownPath).then((data) => data.profile)
  }

  save(payload: SaveBrokerProfileRequest): Promise<PublicBrokerProfile> {
    return this.http
      .put<OwnBrokerProfileResponse>(this.ownPath, payload)
      .then((data) => data.profile)
  }

  publish(): Promise<PublicBrokerProfile> {
    return this.http
      .post<OwnBrokerProfileResponse>(`${this.ownPath}/publish`)
      .then((data) => data.profile)
  }

  unpublish(): Promise<PublicBrokerProfile> {
    return this.http
      .post<OwnBrokerProfileResponse>(`${this.ownPath}/unpublish`)
      .then((data) => data.profile)
  }
}

export const brokerProfileService = new BrokerProfileService()
