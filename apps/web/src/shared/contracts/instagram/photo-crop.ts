import type {
  InstagramCrop,
  InstagramCropCorner,
  InstagramImageSize,
} from '@shared/contracts/instagram/photo-crop.types'

export const defaultInstagramCrop: InstagramCrop = { x: 0.5, y: 0.5, zoom: 1 }
export const instagramMaxZoom = 3
export const instagramMinAspectRatio = 4 / 5
export const instagramMaxAspectRatio = 1.91

export function getInstagramOutputSize(aspectRatio = 1): InstagramImageSize {
  if (
    !Number.isFinite(aspectRatio) ||
    aspectRatio < instagramMinAspectRatio ||
    aspectRatio > instagramMaxAspectRatio
  )
    throw new Error('Invalid Instagram aspect ratio')
  return { width: 1080, height: Math.ceil(1080 / aspectRatio - 1e-9) }
}

export function isValidInstagramPhotoCrops(
  urls: string[],
  crops: (InstagramCrop & { url: string })[],
): boolean {
  if (
    crops.length > urls.length ||
    new Set(crops.map((crop) => crop.url)).size !== crops.length ||
    crops.some((crop) => !urls.includes(crop.url) || !isValidInstagramCrop(crop))
  )
    return false
  if (!crops.some((crop) => crop.aspectRatio !== undefined)) return true
  const ratio = crops.find((crop) => crop.url === urls[0])?.aspectRatio
  return (
    ratio !== undefined &&
    urls.every((url) => crops.find((crop) => crop.url === url)?.aspectRatio === ratio)
  )
}

export function getInstagramAspectRatio(size: InstagramImageSize): number {
  const ratio = Math.min(
    instagramMaxAspectRatio,
    Math.max(instagramMinAspectRatio, size.width / size.height),
  )
  const output = getInstagramOutputSize(ratio)
  return output.width / output.height
}

export function isValidInstagramCrop(crop: InstagramCrop): boolean {
  return (
    Number.isFinite(crop.x) &&
    crop.x >= 0 &&
    crop.x <= 1 &&
    Number.isFinite(crop.y) &&
    crop.y >= 0 &&
    crop.y <= 1 &&
    Number.isFinite(crop.zoom) &&
    crop.zoom >= 1 &&
    crop.zoom <= instagramMaxZoom &&
    (crop.aspectRatio === undefined ||
      (Number.isFinite(crop.aspectRatio) &&
        crop.aspectRatio >= instagramMinAspectRatio &&
        crop.aspectRatio <= instagramMaxAspectRatio))
  )
}

export function getInstagramCropRectangle(
  width: number,
  height: number,
  crop = defaultInstagramCrop,
) {
  if (
    !isValidInstagramCrop(crop) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1
  )
    throw new Error('Invalid Instagram crop dimensions or position')
  const output = getInstagramOutputSize(crop.aspectRatio)
  const ratio = output.width / output.height
  const baseWidth = Math.min(width, height * ratio)
  const cropWidth = Math.min(width, Math.max(1, Math.round(baseWidth / crop.zoom)))
  const cropHeight = Math.min(height, Math.max(1, Math.round(baseWidth / ratio / crop.zoom)))
  return {
    left: Math.round((width - cropWidth) * crop.x),
    top: Math.round((height - cropHeight) * crop.y),
    width: cropWidth,
    height: cropHeight,
  }
}

export function adjustInstagramCrop(
  size: InstagramImageSize,
  crop: InstagramCrop,
  dx: number,
  dy: number,
  corner?: InstagramCropCorner,
): InstagramCrop {
  const rect = getInstagramCropRectangle(size.width, size.height, crop)
  let { left, top, width, height } = rect
  const output = getInstagramOutputSize(crop.aspectRatio)
  const ratio = output.width / output.height
  const baseWidth = Math.min(size.width, size.height * ratio)
  let zoom = crop.zoom
  if (corner) {
    const right = corner === 'topRight' || corner === 'bottomRight'
    const bottom = corner === 'bottomLeft' || corner === 'bottomRight'
    const anchorX = right ? left : left + width
    const anchorY = bottom ? top : top + height
    const delta = ((right ? dx : -dx) + (bottom ? dy : -dy) / ratio) / (1 + 1 / ratio ** 2)
    const maximum = Math.min(
      right ? size.width - anchorX : anchorX,
      (bottom ? size.height - anchorY : anchorY) * ratio,
      baseWidth,
    )
    const minimum = baseWidth / instagramMaxZoom
    const nextWidth = Math.min(maximum, Math.max(minimum, width + delta))
    zoom = Math.min(instagramMaxZoom, Math.max(1, baseWidth / nextWidth))
    const next = getInstagramCropRectangle(size.width, size.height, { ...crop, zoom })
    width = next.width
    height = next.height
    left = right ? anchorX : anchorX - width
    top = bottom ? anchorY : anchorY - height
  } else {
    left = Math.min(size.width - width, Math.max(0, left + dx))
    top = Math.min(size.height - height, Math.max(0, top + dy))
  }
  return {
    ...crop,
    x: size.width > width ? Math.min(1, Math.max(0, left / (size.width - width))) : 0.5,
    y: size.height > height ? Math.min(1, Math.max(0, top / (size.height - height))) : 0.5,
    zoom,
  }
}
