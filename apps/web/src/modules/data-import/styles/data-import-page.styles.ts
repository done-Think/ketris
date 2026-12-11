import type { SxProps, Theme } from '@mui/material'

export const styles = {
  page: { width: '100%', p: 3.5 },
  tabs: { borderBottom: '1px solid', borderColor: 'divider' },
  panel: { pt: 1 },
  description: { color: 'text.secondary', maxWidth: 760 },
  templateButton: { alignSelf: 'flex-start' },
  summary: { fontWeight: 700 },
} satisfies Record<string, SxProps<Theme>>
