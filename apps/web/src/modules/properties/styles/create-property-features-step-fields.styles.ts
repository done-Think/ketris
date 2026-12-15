import type { SxProps, Theme } from '@mui/material'
import { optionFieldSx } from '@shared/styles/option-field.styles'

export const styles = {
  box: {
    display: 'grid',
    gridTemplateColumns: {
      xs: 'repeat(2, minmax(0, 1fr))',
      md: 'repeat(4, minmax(0, 1fr))',
    },
    gap: { xs: 1.2, md: 2 },
  },
  formControlLabel: optionFieldSx,
} satisfies Record<string, SxProps<Theme>>
