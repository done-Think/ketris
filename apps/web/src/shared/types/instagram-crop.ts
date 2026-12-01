import type { ImgHTMLAttributes } from 'react'

export type InstagramCrop = { x: number; y: number; zoom: number; aspectRatio?: number }
export type InstagramPhotoCrop = InstagramCrop & { url: string }
export type InstagramImageSize = { width: number; height: number }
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
export type InstagramCropCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
export type InstagramCropDrag = {
  corner?: InstagramCropCorner
  pointerId: number
  startX: number
  startY: number
  frameWidth: number
  crop: InstagramCrop
}
