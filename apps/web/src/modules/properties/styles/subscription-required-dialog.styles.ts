import type { SxProps, Theme } from '@mui/material'

export const styles = {
  viewPlans: {
    px: 2,
    py: 0.75,
    borderRadius: 1,
    bgcolor: 'primary.main',
    color: 'primary.contrastText',
    typography: 'button',
    '&:hover': { bgcolor: 'primary.dark' },
  },
} satisfies Record<string, SxProps<Theme>>
