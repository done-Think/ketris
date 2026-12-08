import type { SxProps, Theme } from '@mui/material'
import { optionFieldSx } from './property-option-field.styles'

export const styles = {
  formControlLabel: optionFieldSx,
} satisfies Record<string, SxProps<Theme>>
