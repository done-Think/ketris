import type { SxProps, Theme } from '@mui/material'
import { radius, surface } from '@shared/theme/tokens'

export const opportunityPanelTitleSx = {
  mb: 1.35,
  fontSize: 16,
  fontWeight: 800,
  textAlign: 'center',
} satisfies SxProps<Theme>

export const opportunityPanelListSx = {
  display: 'flex',
  minHeight: 0,
  flex: 1,
  flexDirection: 'column',
  p: 1,
  borderRadius: `${radius.sm}px`,
  bgcolor: surface.app,
  overflowY: 'auto',
  scrollbarWidth: 'thin',
} satisfies SxProps<Theme>
