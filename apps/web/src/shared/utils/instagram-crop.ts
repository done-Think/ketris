import type {
  InstagramCrop,
  InstagramCropCorner,
  InstagramImageSize,
} from '@shared/types/instagram-crop'

export const defaultInstagramCrop: InstagramCrop = { x: 0.5, y: 0.5, zoom: 1 }
export const instagramMaxZoom = 3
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
    crop.zoom <= instagramMaxZoom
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
  const side = Math.max(1, Math.round(Math.min(width, height) / crop.zoom))
  return {
    left: Math.round((width - side) * crop.x),
    top: Math.round((height - side) * crop.y),
    width: side,
    height: side,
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
  const baseWidth = Math.min(size.width, size.height)
  let zoom = crop.zoom
  if (corner) {
    const right = corner === 'topRight' || corner === 'bottomRight'
    const bottom = corner === 'bottomLeft' || corner === 'bottomRight'
    const anchorX = right ? left : left + width
    const anchorY = bottom ? top : top + height
    const delta = ((right ? dx : -dx) + (bottom ? dy : -dy)) / 2
    const maximum = Math.min(
      right ? size.width - anchorX : anchorX,
      bottom ? size.height - anchorY : anchorY,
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
