import { capture, radius } from './tokens'

import type { FaceRing, ViewportCorner as Corner } from '../types/capture.types'

export const faceRingColor: Record<FaceRing, string> = {
  warn: capture.guideWarn,
  active: capture.guideActive,
  ok: capture.guideOk,
}

export const corners: Corner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']

export const faceViewportStyles = {
  media: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    transform: 'scaleX(-1)',
  },
  stage: {
    position: 'relative',
    flex: '0 0 auto',
    width: '100%',
    maxWidth: { xs: 384, md: 560 },
    minHeight: 0,
    maxHeight: 480,
    aspectRatio: { xs: '4 / 5', md: '4 / 3' },
    alignSelf: 'center',
    borderRadius: `${radius.lg}px`,
    overflow: 'hidden',
    display: 'grid',
    placeItems: 'center',
    bgcolor: capture.viewport,
    mx: 'auto',
  },
  silhouette: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -44%)',
    color: capture.silhouette,
  },
  mask: {
    position: 'relative',
    width: 'min(236px, 82%)',
    height: 'auto',
    aspectRatio: '236 / 312',
    borderRadius: '50%',
    boxShadow: `0 0 0 600px ${capture.overlay}`,
  },
  ring: {
    position: 'absolute',
    width: 'min(252px, 88%)',
    height: 'auto',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  },
  arrow: (side: 'left' | 'right') => ({
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
    color: 'common.white',
    fontSize: 48,
    ...(side === 'left' ? { left: 14 } : { right: 14 }),
  }),
}
