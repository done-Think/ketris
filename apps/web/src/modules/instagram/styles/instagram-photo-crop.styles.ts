import type { SxProps, Theme } from '@mui/material'
import { alpha, radius, surface } from '@shared/theme/tokens'
import type {
  InstagramImageSize,
  InstagramCrop,
  InstagramCropCorner,
} from '@shared/contracts/instagram/photo-crop.types'
import { getInstagramCropRectangle } from '@shared/contracts/instagram/photo-crop'

export const styles = {
  reorderableImage: {
    cursor: 'grab',
    WebkitTouchCallout: 'none',
    '&:active': { cursor: 'grabbing' },
  } satisfies SxProps<Theme>,
  frame: {
    position: 'relative',
    width: '100%',
    aspectRatio: '1',
    overflow: 'hidden',
  } satisfies SxProps<Theme>,
  image: {
    width: '100%',
    aspectRatio: '1',
    objectFit: 'cover',
    objectPosition: 'center',
    display: 'block',
    userSelect: 'none',
    WebkitUserDrag: 'none',
  } satisfies SxProps<Theme>,
  positionedImage: (size: InstagramImageSize, crop?: InstagramCrop): SxProps<Theme> => {
    const rect = getInstagramCropRectangle(size.width, size.height, crop)
    return {
      position: 'absolute',
      maxWidth: 'none',
      width: `${(size.width / rect.width) * 100}%`,
      height: `${(size.height / rect.height) * 100}%`,
      aspectRatio: 'auto',
      left: `${(-rect.left / rect.width) * 100}%`,
      top: `${(-rect.top / rect.height) * 100}%`,
    }
  },
  editorFrame: (size: InstagramImageSize | null): SxProps<Theme> => ({
    flexShrink: 0,
    position: 'relative',
    maxWidth: size ? Math.min(440, (420 * size.width) / size.height) : 440,
    mx: 'auto',
    width: '100%',
    borderRadius: `${radius.sm}px`,
    overflow: 'hidden',
    touchAction: 'none',
  }),
  originalImage: {
    display: 'block',
    width: '100%',
    height: 'auto',
    userSelect: 'none',
    pointerEvents: 'none',
  } satisfies SxProps<Theme>,
  cropSelection: (size: InstagramImageSize, crop: InstagramCrop): SxProps<Theme> => {
    const rectangle = getInstagramCropRectangle(size.width, size.height, crop)
    return {
      position: 'absolute',
      boxSizing: 'border-box',
      left: `${(rectangle.left / size.width) * 100}%`,
      top: `${(rectangle.top / size.height) * 100}%`,
      width: `${(rectangle.width / size.width) * 100}%`,
      height: `${(rectangle.height / size.height) * 100}%`,
      border: `2px solid ${surface.lightText}`,
      boxShadow: `0 0 0 9999px ${alpha.black[60]}`,
    }
  },
  moveSelection: {
    border: 0,
    p: 0,
    bgcolor: 'transparent',
    position: 'absolute',
    inset: 0,
    cursor: 'move',
    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -4 },
  } satisfies SxProps<Theme>,
  corner: (corner: InstagramCropCorner): SxProps<Theme> => ({
    position: 'absolute',
    width: 28,
    height: 28,
    p: 0,
    border: 0,
    bgcolor: 'transparent',
    touchAction: 'none',
    ...(corner.startsWith('top') ? { top: -2 } : { bottom: -2 }),
    ...(corner.endsWith('Left') ? { left: -2 } : { right: -2 }),
    cursor: corner === 'topLeft' || corner === 'bottomRight' ? 'nwse-resize' : 'nesw-resize',
    '&::after': {
      content: "''",
      position: 'absolute',
      width: 12,
      height: 12,
      border: `2px solid ${surface.lightText}`,
      bgcolor: 'primary.main',
      borderRadius: '50%',
      ...(corner.startsWith('top') ? { top: 0 } : { bottom: 0 }),
      ...(corner.endsWith('Left') ? { left: 0 } : { right: 0 }),
    },
    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
  }),
  actions: { flexWrap: 'wrap', gap: 1 } satisfies SxProps<Theme>,
}
