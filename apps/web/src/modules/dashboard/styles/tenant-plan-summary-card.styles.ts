import type { SxProps, Theme } from '@mui/material'
import { brand } from '@shared/theme/tokens'

export const styles = {
  card: {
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
    px: { xs: 2, md: 3 },
    py: { xs: 2.2, md: 2.8 },
  },
  header: { alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.6 },
  title: { color: brand.graphite[500], fontSize: 18, fontWeight: 700 },
  actions: { display: 'flex', gap: 1, mt: 2.4 },
  mainAction: { flex: 1 },
} satisfies Record<string, SxProps<Theme>>
