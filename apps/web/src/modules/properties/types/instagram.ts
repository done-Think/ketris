import type { ReactNode } from 'react'
import type { InstagramPhotoCrop } from '@shared/contracts/instagram/photo-crop.types'
import type { components, operations } from '@shared/types/generated/api'

export type PropertyInstagramPublicationInput = NonNullable<
  operations['postInstagramPropertiesByPropertyIdPublications']['requestBody']
>['content']['application/json']
export type PropertyInstagramPost = Omit<PropertyInstagramPublicationInput, 'requestId'>
export type PropertyInstagramQueueResult = 'skipped' | 'queued' | 'retryable' | 'failed'
export type PropertyInstagramPublicationRequest = {
  propertyId: string
  input: PropertyInstagramPublicationInput
}
export type PropertyInstagramPublicationStatus =
  components['schemas']['InstagramPublication']['status']
export type QueuePropertyInstagramPublication = (
  request: PropertyInstagramPublicationRequest,
) => Promise<{ publication: { status: PropertyInstagramPublicationStatus } }>

export type PropertyInstagramPanelSlotProps = {
  propertyId: string
  published: boolean
  images: string[]
  caption: string
}
export type RenderPropertyInstagramPanel = (props: PropertyInstagramPanelSlotProps) => ReactNode

export type PropertyInstagramReviewSlotProps = {
  enabled: boolean
  onEnabledChange: (enabled: boolean) => void
  caption: string
  onCaptionChange: (caption: string) => void
  selected: string[]
  onSelectionChange: (images: string[]) => void
  crops: InstagramPhotoCrop[]
  onCropsChange: (crops: InstagramPhotoCrop[]) => void
  images: string[]
  defaultCaption: string
  websiteSelected: boolean
  websiteRequirement?: 'selected' | 'published'
  photosError: boolean
}
export type RenderPropertyInstagramReview = (props: PropertyInstagramReviewSlotProps) => ReactNode
