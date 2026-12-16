import type { SxProps, Theme } from '@mui/material'

export const styles = {
  page: { width: '100%', p: 3.5 },
  panelBody: { p: 2.4 },
  fields: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
    gap: 2,
    m: 0,
  },
  label: { color: 'text.secondary', typography: 'body2' },
  value: { m: 0, typography: 'subtitle1', fontWeight: 600 },
} satisfies Record<string, SxProps<Theme>>
