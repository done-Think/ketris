import type { SxProps, Theme } from '@mui/material'

import { styles as trialExpiredStyles } from './trial-expired-dialog.styles'

export const styles = {
  ...trialExpiredStyles,
  hero: (theme: Theme) => ({
    display: 'flex',
    flexDirection: 'column',
    gap: { xs: 1.2, md: 1.6 },
    flex: { md: '0 0 300px' },
    px: { xs: 2, md: 3 },
    py: { xs: 2.2, md: 3.6 },
    color: theme.palette.error.contrastText,
    background: `linear-gradient(160deg, ${theme.palette.error.main} 0%, ${theme.palette.error.dark} 100%)`,
  }),
} satisfies Record<string, SxProps<Theme>>
