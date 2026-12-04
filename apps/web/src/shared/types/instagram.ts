import type { InstagramPhotoCrop } from './instagram-crop'

export type InstagramConnectionState = {
  configured: boolean
  connected: boolean
  accountId?: string
  username?: string
  expiresAt?: string
  expired?: boolean
}
export type InstagramPublicationState = {
  id: string
  propertyId: string
  accountId: string
  status:
    | 'QUEUED'
    | 'PREPARING'
    | 'READY'
    | 'PUBLISHING'
    | 'VERIFYING'
    | 'PUBLISHED'
    | 'FAILED'
    | 'BLOCKED'
    | 'CANCELLED'
  permalink: string | null
  errorCode: string | null
  createdAt: string
}
export type InstagramPublicationInput = {
  caption: string
  imageUrls: string[]
  imageCrops?: InstagramPhotoCrop[]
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
