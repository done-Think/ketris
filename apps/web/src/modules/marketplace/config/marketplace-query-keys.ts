import { queryDomainKeys } from '@shared/config/query-domains'
import type { QueryScope } from '@shared/hooks/use-query-scope'
import type { DirectoryListFilters } from '../types/directory'
import type { SearchPropertiesFilters } from '../types/public-property'
import { defaultHomePurpose } from './home'
import type { PublicProfileKind } from '../types/profile-address'
import type { ReceivedReviewsQuery } from '../types/received-reviews'
import type { PublicReviewCommentsSubject } from '../types/review-comments'

export const marketplaceQueryKeys = {
  all: queryDomainKeys.marketplace,
  stats: () => [...marketplaceQueryKeys.all, 'stats'] as const,
  viewerLocation: () => [...marketplaceQueryKeys.all, 'viewer-location'] as const,
  properties: () => [...marketplaceQueryKeys.all, 'properties'] as const,
  search: (filters: SearchPropertiesFilters) =>
    [...marketplaceQueryKeys.properties(), 'search', filters] as const,
  recent: (
    page: number,
    pageSize: number,
    purpose: SearchPropertiesFilters['purpose'] = defaultHomePurpose,
  ) => [...marketplaceQueryKeys.properties(), 'recent', page, pageSize, purpose] as const,
  brokers: (filters: DirectoryListFilters) =>
    [...marketplaceQueryKeys.all, 'brokers', filters] as const,
  broker: (id: string) => [...marketplaceQueryKeys.all, 'broker', id] as const,
  agencies: (filters: DirectoryListFilters) =>
    [...marketplaceQueryKeys.all, 'agencies', filters] as const,
  agency: (id: string) => [...marketplaceQueryKeys.all, 'agency', id] as const,
  own: (actorKey: QueryScope) => [...marketplaceQueryKeys.all, 'own', ...actorKey] as const,
  ownBroker: (actorKey: QueryScope) => [...marketplaceQueryKeys.own(actorKey), 'broker'] as const,
  ownAgency: (actorKey: QueryScope) => [...marketplaceQueryKeys.own(actorKey), 'agency'] as const,
  ownAddress: (actorKey: QueryScope, kind: PublicProfileKind) =>
    [...marketplaceQueryKeys.own(actorKey), 'address', kind] as const,
  addressAvailability: (actorKey: QueryScope, kind: PublicProfileKind, handle: string | null) =>
    [...marketplaceQueryKeys.ownAddress(actorKey, kind), 'availability', handle] as const,
  tenantAgents: (actorKey: QueryScope) =>
    [...marketplaceQueryKeys.own(actorKey), 'tenant-agents'] as const,
  profileMediaUpload: () => [...marketplaceQueryKeys.all, 'profile-media-upload'] as const,
  logoPalette: (logoUrl: string) => [...marketplaceQueryKeys.all, 'logo-palette', logoUrl] as const,
  visitReview: (token: string) => [...marketplaceQueryKeys.all, 'visit-review', token] as const,
  reviewCommentsAll: () => [...marketplaceQueryKeys.all, 'review-comments'] as const,
  reviewComments: (subject: PublicReviewCommentsSubject, profileId: string) =>
    [...marketplaceQueryKeys.reviewCommentsAll(), subject, profileId] as const,
  receivedReviewsAll: (actorKey: QueryScope) =>
    [...marketplaceQueryKeys.own(actorKey), 'received-reviews'] as const,
  receivedReviews: (actorKey: QueryScope, query: ReceivedReviewsQuery) =>
    [...marketplaceQueryKeys.receivedReviewsAll(actorKey), query] as const,
  favoritesAll: () => [...marketplaceQueryKeys.all, 'favorites'] as const,
  favorites: (actorKey: QueryScope) =>
    [...marketplaceQueryKeys.favoritesAll(), ...actorKey] as const,
}
