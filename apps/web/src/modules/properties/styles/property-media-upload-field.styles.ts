import { alpha, iconSize, radius, surface, brand } from '@shared/theme/tokens'
import type { SxProps, Theme } from '@mui/material'

export const styles = {
  cloudUploadOutlinedIcon: { color: brand.neutral[500], fontSize: iconSize.xl },
  typography: { color: brand.neutral[500], fontWeight: 900 },
  rejectTypography: { color: 'error.main', fontWeight: 900 },
  hint: { color: brand.neutral[500], fontSize: 13 },
  rejectHint: { color: 'error.main', fontSize: 13 },
  box: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr))' },
    gap: 1.6,
  },
  box2: { position: 'relative' },
  featuredImage: { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
  featuredButton: { mt: 1, fontSize: 13 },
  box3: {
    display: 'block',
    width: '100%',
    aspectRatio: '1 / 1',
    objectFit: 'cover',
    borderRadius: `${radius.sm}px`,
  },
  iconButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    bgcolor: alpha.black[60],
    color: surface.lightText,
    '&:hover': { bgcolor: alpha.black[80] },
  },
  closeRoundedIcon: { fontSize: iconSize.sm },
} satisfies Record<string, SxProps<Theme>>
