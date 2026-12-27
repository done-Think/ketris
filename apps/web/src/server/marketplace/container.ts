import 'server-only'

import { GetAgencyProfileUseCase } from './application/use-cases/get-agency-profile.use-case'
import { GetBrokerProfileUseCase } from './application/use-cases/get-broker-profile.use-case'
import { GetOwnAgencyProfileUseCase } from './application/use-cases/get-own-agency-profile.use-case'
import { GetOwnBrokerProfileUseCase } from './application/use-cases/get-own-broker-profile.use-case'
import { GetMarketplaceStatsUseCase } from './application/use-cases/get-marketplace-stats.use-case'
import { GetProfileMediaUseCase } from './application/use-cases/get-profile-media.use-case'
import { GetPropertyUseCase } from './application/use-cases/get-property.use-case'
import { ListAgencyProfilesUseCase } from './application/use-cases/list-agency-profiles.use-case'
import { ListBrokerProfilesUseCase } from './application/use-cases/list-broker-profiles.use-case'
import { SearchPropertiesUseCase } from './application/use-cases/search-properties.use-case'
import { PublishAgencyProfileUseCase } from './application/use-cases/publish-agency-profile.use-case'
import { PublishBrokerProfileUseCase } from './application/use-cases/publish-broker-profile.use-case'
import { SaveAgencyProfileUseCase } from './application/use-cases/save-agency-profile.use-case'
import { SaveBrokerProfileUseCase } from './application/use-cases/save-broker-profile.use-case'
import { notificationEvents } from '@server/notifications/public/notify'
import { SubmitInquiryUseCase } from './application/use-cases/submit-inquiry.use-case'
import { UnpublishAgencyProfileUseCase } from './application/use-cases/unpublish-agency-profile.use-case'
import { UnpublishBrokerProfileUseCase } from './application/use-cases/unpublish-broker-profile.use-case'
import { UploadProfileMediaUseCase } from './application/use-cases/upload-profile-media.use-case'
import { PrismaAgencyProfileRepository } from './infrastructure/prisma-agency-profile.repository'
import { PrismaBrokerProfileRepository } from './infrastructure/prisma-broker-profile.repository'
import { ReviewsPublicRatings } from './infrastructure/reviews-public-ratings'
import { ReviewsPublicComments } from './infrastructure/reviews-public-comments'
import {
  ListAgencyReviewCommentsUseCase,
  ListBrokerReviewCommentsUseCase,
  ReportReviewCommentUseCase,
} from './application/use-cases/review-comments.use-case'
import { PrismaInquiryRepository } from './infrastructure/prisma-inquiry.repository'
import { PrismaMarketplaceStatsReader } from './infrastructure/prisma-marketplace-stats.reader'
import { PrismaPublicPropertyRepository } from './infrastructure/prisma-public-property.repository'
import { LocalProfileMediaStorage } from './infrastructure/local-profile-media-storage'
import { S3ProfileMediaStorage } from './infrastructure/s3-profile-media-storage'
import { shouldUseLocalUploadsStorage } from '@server/shared/storage/s3-client'
import { addressGeocoder } from '@server/shared/location/geocoder'
import { SharpImageSanitizer } from '@server/shared/images/sharp-image-sanitizer'
import { ResolvePublishedPropertyLocationsUseCase } from './application/use-cases/resolve-published-property-locations.use-case'
import { PrismaPublishedPropertyLocationRepository } from './infrastructure/prisma-published-property-location.repository'
import { ProfileAddressUseCase } from './application/use-cases/profile-address.use-case'
import { PrismaProfileAddressRepository } from './infrastructure/prisma-profile-address.repository'
import { FavoritePropertiesUseCase } from './application/use-cases/favorite-properties.use-case'
import { PrismaFavoritePropertyRepository } from './infrastructure/prisma-favorite-property.repository'

const propertyRepository = new PrismaPublicPropertyRepository()
const propertyLocations = new ResolvePublishedPropertyLocationsUseCase(
  new PrismaPublishedPropertyLocationRepository(),
  addressGeocoder,
)
const inquiryRepository = new PrismaInquiryRepository()
const brokerProfileRepository = new PrismaBrokerProfileRepository()
const agencyProfileRepository = new PrismaAgencyProfileRepository()
const publicRatings = new ReviewsPublicRatings()
const publicReviewComments = new ReviewsPublicComments()
const profileMediaStorage = shouldUseLocalUploadsStorage()
  ? new LocalProfileMediaStorage()
  : new S3ProfileMediaStorage()

export const marketplaceContainer = {
  profileAddressUseCase: new ProfileAddressUseCase(new PrismaProfileAddressRepository()),
  searchPropertiesUseCase: new SearchPropertiesUseCase(propertyRepository, propertyLocations),
  getPropertyUseCase: new GetPropertyUseCase(
    propertyRepository,
    addressGeocoder,
    propertyLocations,
  ),
  getMarketplaceStatsUseCase: new GetMarketplaceStatsUseCase(new PrismaMarketplaceStatsReader()),
  submitInquiryUseCase: new SubmitInquiryUseCase(
    propertyRepository,
    inquiryRepository,
    notificationEvents,
  ),
  favoritePropertiesUseCase: new FavoritePropertiesUseCase(
    new PrismaFavoritePropertyRepository(),
    propertyRepository,
  ),

  getBrokerProfileUseCase: new GetBrokerProfileUseCase(brokerProfileRepository, publicRatings),
  listBrokerProfilesUseCase: new ListBrokerProfilesUseCase(brokerProfileRepository, publicRatings),
  getOwnBrokerProfileUseCase: new GetOwnBrokerProfileUseCase(brokerProfileRepository),
  saveBrokerProfileUseCase: new SaveBrokerProfileUseCase(brokerProfileRepository),
  publishBrokerProfileUseCase: new PublishBrokerProfileUseCase(brokerProfileRepository),
  unpublishBrokerProfileUseCase: new UnpublishBrokerProfileUseCase(brokerProfileRepository),

  getAgencyProfileUseCase: new GetAgencyProfileUseCase(agencyProfileRepository, publicRatings),
  listAgencyProfilesUseCase: new ListAgencyProfilesUseCase(agencyProfileRepository, publicRatings),
  getOwnAgencyProfileUseCase: new GetOwnAgencyProfileUseCase(agencyProfileRepository),
  saveAgencyProfileUseCase: new SaveAgencyProfileUseCase(agencyProfileRepository),
  publishAgencyProfileUseCase: new PublishAgencyProfileUseCase(agencyProfileRepository),
  unpublishAgencyProfileUseCase: new UnpublishAgencyProfileUseCase(agencyProfileRepository),

  uploadProfileMediaUseCase: new UploadProfileMediaUseCase(
    profileMediaStorage,
    new SharpImageSanitizer(),
  ),
  getProfileMediaUseCase: new GetProfileMediaUseCase(profileMediaStorage),

  listAgencyReviewCommentsUseCase: new ListAgencyReviewCommentsUseCase(
    agencyProfileRepository,
    publicReviewComments,
  ),
  listBrokerReviewCommentsUseCase: new ListBrokerReviewCommentsUseCase(
    brokerProfileRepository,
    publicReviewComments,
  ),
  reportReviewCommentUseCase: new ReportReviewCommentUseCase(
    agencyProfileRepository,
    brokerProfileRepository,
    publicReviewComments,
  ),
}
