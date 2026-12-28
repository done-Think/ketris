import type { SxProps, Theme } from '@mui/material'

export const styles = {
  content: { display: 'flex', flexDirection: 'column', gap: 1.5 },
  message: { color: 'text.secondary', typography: 'body1' },
  price: { color: 'text.primary', typography: 'h6', fontWeight: 700 },
} satisfies Record<string, SxProps<Theme>>
