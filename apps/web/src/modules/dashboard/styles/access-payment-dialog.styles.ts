import type { SxProps, Theme } from '@mui/material'

export const styles = {
  content: { display: 'flex', flexDirection: 'column', gap: 2 },
  planName: { color: 'text.secondary', typography: 'body2' },
  price: { typography: 'h6', fontWeight: 700 },
} satisfies Record<string, SxProps<Theme>>
