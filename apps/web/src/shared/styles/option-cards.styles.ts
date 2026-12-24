import type { SxProps, Theme } from '@mui/material'
import { brand, radius, surface } from '@shared/theme/tokens'

export const optionCardsStyles = {
  group: { display: 'grid', gap: 1 },
  label: {
    color: surface.darkText,
    fontSize: 14,
    fontWeight: 700,
    mb: 1,
    '&.Mui-focused': { color: surface.darkText },
  },
  required: { color: brand.magenta[500], ml: 0.4 },
  text: { display: 'grid', py: 0.3 },
  optionLabel: { color: surface.darkText, fontSize: 14, fontWeight: 700, lineHeight: 1.35 },
  optionHint: { color: brand.neutral[500], fontSize: 12.5, lineHeight: 1.35 },
  error: { mt: 0.5, mx: 0 },
} satisfies Record<string, SxProps<Theme>>

export function optionCardSx(selected: boolean): SxProps<Theme> {
  return {
    alignItems: 'flex-start',
    border: '1px solid',
    borderColor: selected ? brand.magenta[400] : 'divider',
    borderRadius: `${radius.sm}px`,
    bgcolor: selected ? brand.magenta[50] : surface.paper,
    mx: 0,
    pl: 0.5,
    pr: 1.5,
    py: 0.5,
    transition: 'border-color .15s, background-color .15s',
  }
}
