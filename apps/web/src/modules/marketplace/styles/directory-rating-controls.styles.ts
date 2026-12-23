import type { SxProps, Theme } from '@mui/material'
import { alpha, brand, iconSize, radius, reviewColor, surface } from '@shared/theme/tokens'

export const styles = {
  root: {
    display: 'flex',
    alignItems: 'center',
    gap: 1,
    flexWrap: 'wrap',
  },
  sort: {
    minWidth: 190,
    flex: { xs: '1 1 190px', md: '0 0 auto' },
    '& .MuiOutlinedInput-root': {
      minHeight: 44,
      borderRadius: `${radius.sm}px`,
      bgcolor: surface.paper,
      fontSize: 13,
      fontWeight: 600,
    },
    '& .MuiInputLabel-root': { fontSize: 13 },
  },
  chip: (active: boolean): SxProps<Theme> => ({
    height: 44,
    borderRadius: `${radius.sm}px`,
    fontSize: 13,
    fontWeight: 700,
    border: '1px solid',
    borderColor: active ? brand.magenta[500] : alpha.graphite[8],
    bgcolor: active ? alpha.magenta[10] : surface.paper,
    color: active ? brand.magenta[600] : brand.graphite[500],
    '&:hover': { bgcolor: active ? alpha.magenta[14] : alpha.magenta[6] },
    '& .MuiChip-icon': { color: reviewColor.star, fontSize: iconSize.lg },
  }),
} satisfies Record<string, SxProps<Theme> | ((active: boolean) => SxProps<Theme>)>
