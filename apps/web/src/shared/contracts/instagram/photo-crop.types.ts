export type InstagramCrop = { x: number; y: number; zoom: number; aspectRatio?: number }
export type InstagramPhotoCrop = InstagramCrop & { url: string }
export type InstagramImageSize = { width: number; height: number }
export type InstagramCropCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
