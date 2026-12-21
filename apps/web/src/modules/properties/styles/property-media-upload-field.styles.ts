import { alpha, iconSize, radius, surface } from '@shared/theme/tokens'
import type { SxProps, Theme } from '@mui/material'

export const styles = {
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
