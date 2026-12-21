import type { SxProps, Theme } from '@mui/material'

export const styles = {
  page: { width: '100%', p: 3.5 },
  tabs: {
    borderBottom: '1px solid',
    borderColor: 'divider',
    '& .MuiTab-root': { minWidth: 0, flex: { xs: 1, sm: 'none' }, px: { xs: 1, sm: 2 } },
  },
  panel: { pt: 1, '&[hidden]': { display: 'none' } },
  description: { color: 'text.secondary', maxWidth: 760 },
  actionButton: { alignSelf: 'flex-start' },
  actions: { flexWrap: 'wrap' },
  summary: { fontWeight: 700 },
} satisfies Record<string, SxProps<Theme>>
