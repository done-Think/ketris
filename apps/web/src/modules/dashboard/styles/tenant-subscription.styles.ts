import type { SxProps, Theme } from '@mui/material'

export const styles = {
  cardBody: { p: 2.4 },
  pixBody: {
    p: 2.4,
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', md: 'auto minmax(0, 1fr)' },
    gap: 2.4,
    alignItems: 'center',
  },
  pixImage: { width: 200, height: 200, display: 'block' },
  pixPayload: {
    typography: 'body2',
    fontFamily: 'monospace',
    wordBreak: 'break-all',
    bgcolor: 'action.hover',
    borderRadius: 1,
    p: 1.2,
  },
} satisfies Record<string, SxProps<Theme>>
