import type {
  CreatePropertyStepKey,
  CreateDashboardPropertyFormValues,
  DashboardPropertyDetailTab,
  DashboardPropertyFilterKey,
  PropertyMediaUploadErrorKey,
} from '../types/dashboard-property'

export const dashboardPropertyTabs: DashboardPropertyDetailTab[] = [
  'data',
  'media',
  'values',
  'history',
]

export const createPropertySteps: Array<{ key: CreatePropertyStepKey }> = [
  { key: 'basic' },
  { key: 'address' },
  { key: 'features' },
  { key: 'media' },
  { key: 'values' },
  { key: 'publishing' },
]

export const createPropertyTypeOptions = [
  'apartment',
  'house',
  'studio',
  'penthouse',
  'commercial',
  'loft',
  'other',
] as const

export const createPropertyPurposeOptions = ['RENT', 'SALE'] as const

export const createPropertyFeatureOptions = [
  'furnished',
  'gourmetBalcony',
  'petFriendly',
  'concierge24h',
] as const

export const createPropertyPublishingOptions = [
  'publishAfterReview',
  'allowWhatsappContact',
  'featured',
] as const

export const propertyStatusFilters: Array<{ label: DashboardPropertyFilterKey }> = [
  { label: 'all' },
  { label: 'available' },
  { label: 'rented' },
  { label: 'sold' },
  { label: 'inReview' },
  { label: 'inactive' },
]

export const propertyFormStepFields: Record<
  CreatePropertyStepKey,
  Array<keyof CreateDashboardPropertyFormValues>
> = {
  basic: ['type', 'purpose', 'title', 'description', 'ownerUserId', 'brokerIds'],
  address: ['street', 'number', 'complement', 'neighborhood', 'city', 'state', 'zipCode'],
  features: ['bedrooms', 'bathrooms', 'parkingSpaces', 'area', 'features'],
  media: ['media'],
  values: [
    'mainValue',
    'rentalValue',
    'condominium',
    'propertyTax',
    'negotiationTerm',
    'negotiationConditions',
  ],
  publishing: [
    'publishingOptions',
    'instagramEnabled',
    'instagramCaption',
    'instagramImageUrls',
    'instagramImageCrops',
  ],
}

export const propertyMediaAcceptedTypes = {
  'image/jpeg': [],
  'image/png': [],
  'image/webp': [],
}
export const propertyMediaMaxSizeMb = 8
export const propertyMediaMaxSizeBytes = propertyMediaMaxSizeMb * 1024 * 1024
export const propertyMediaRejectionAutoHideMs = 6000
export const propertyMediaUploadErrorKeys: Partial<Record<string, PropertyMediaUploadErrorKey>> = {
  PROPERTY_MEDIA_STORAGE_UNAVAILABLE: 'mediaStorageUnavailableFileError',
  PROPERTY_MEDIA_VALIDATION_ERROR: 'mediaRejectedType',
}
