import type { ImgHTMLAttributes } from 'react'
import type { components, operations } from '@shared/types/generated/api'
import type {
  InstagramCrop,
  InstagramCropCorner,
  InstagramImageSize,
  InstagramPhotoCrop,
} from '@shared/contracts/instagram/photo-crop.types'

export type InstagramConnectionState = components['schemas']['InstagramConnection']
export type InstagramPublicationState = components['schemas']['InstagramPublication']
export type InstagramPublicationStatus = InstagramPublicationState['status']
export type InstagramPublicationList = { publications: InstagramPublicationState[] }
export type InstagramPublicationInput = NonNullable<
  operations['postInstagramPropertiesByPropertyIdPublications']['requestBody']
>['content']['application/json']
export type InstagramPublicationRequest = { propertyId: string; input: InstagramPublicationInput }
export type InstagramRetryRequest = { id: string; requestId: string }
export type InstagramPropertyPanelProps = {
  propertyId: string
  published: boolean
  images: string[]
  caption: string
}
export type InstagramWebsiteRequirement = 'selected' | 'published'
export type InstagramPublicationReviewProps = {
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
  websiteRequirement?: InstagramWebsiteRequirement
  photosError: boolean
}
export type InstagramPostEditorProps = {
  crops: InstagramPhotoCrop[]
  onCropsChange: (crops: InstagramPhotoCrop[]) => void
  images: string[]
  selected: string[]
  caption: string
  onSelectionChange: (images: string[]) => void
  onCaptionChange: (caption: string) => void
  onReadyChange?: (ready: boolean) => void
  disabled?: boolean
}

export type InstagramPhotoDrag = {
  url: string
  targetUrl: string
  pointerId: number
  startX: number
  startY: number
  active: boolean
  touchPending: boolean
}

export type InstagramPhotoPreviewProps = {
  url: string
  crop?: InstagramCrop
  imageProps?: ImgHTMLAttributes<HTMLImageElement>
  onSize?: (size: InstagramImageSize) => void
  reorderable?: boolean
}
export type InstagramPhotoCropperProps = {
  url: string
  crop?: InstagramCrop
  onSave: (crop: InstagramCrop) => void
  onClose: () => void
  onSize?: (size: InstagramImageSize) => void
}
export type InstagramCropDrag = {
  corner?: InstagramCropCorner
  pointerId: number
  startX: number
  startY: number
  frameWidth: number
  crop: InstagramCrop
}
