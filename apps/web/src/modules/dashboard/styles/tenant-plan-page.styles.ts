import type { SxProps, Theme } from '@mui/material'

export const styles = {
  page: { width: '100%', p: { xs: 2, md: 3.5 } },
  overview: {
    display: 'flex',
    flexDirection: { xs: 'column', md: 'row' },
    borderRadius: 'inherit',
    overflow: 'hidden',
  },
  side: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
    px: { xs: 2, md: 3.6 },
    py: { xs: 2.2, md: 3.2 },
  },
  unavailable: { mt: 2 },
  actions: {
    display: 'flex',
    flexDirection: { xs: 'column', sm: 'row' },
    gap: 1,
    mt: 2.6,
  },
  mainAction: { flex: 1 },
  backToProperty: { alignSelf: 'center', mt: 1.6, typography: 'button' },
} satisfies Record<string, SxProps<Theme>>
