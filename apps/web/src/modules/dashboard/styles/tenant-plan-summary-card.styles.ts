import type { SxProps, Theme } from '@mui/material'

export const styles = {
  body: {
    p: 2.4,
    display: 'flex',
    flexDirection: { xs: 'column', sm: 'row' },
    alignItems: { xs: 'flex-start', sm: 'center' },
    justifyContent: 'space-between',
    gap: 2,
  },
  title: { fontWeight: 700 },
  planName: { color: 'text.secondary', typography: 'body2' },
  price: { typography: 'h6', fontWeight: 700 },
  actions: { alignItems: 'center', flexShrink: 0 },
  change: {
    px: 2,
    py: 0.75,
    borderRadius: 1,
    border: 1,
    borderColor: 'primary.main',
    color: 'primary.main',
    typography: 'button',
    whiteSpace: 'nowrap',
  },
} satisfies Record<string, SxProps<Theme>>
