import type { SxProps, Theme } from '@mui/material'
import { radius, surface } from '@shared/theme/tokens'

export const styles = {
  container: { py: { xs: 2, sm: 4 } },
  header: { mb: 3 },
  language: { minWidth: 150 },
  editor: { p: { xs: 2, sm: 3 }, borderRadius: `${radius.md}px` },
  originals: { mt: 3 },
  originalGrid: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
    gap: 2,
    alignItems: 'start',
  },
  originalImage: {
    width: '100%',
    height: 'auto',
    display: 'block',
    borderRadius: `${radius.sm}px`,
  },
  phone: {
    width: '100%',
    maxWidth: 390,
    mx: 'auto',
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: `${radius.xl}px`,
    overflow: 'hidden',
    bgcolor: surface.app,
  },
  iframe: { display: 'block', width: '100%', height: 844, border: 0 },
} satisfies Record<string, SxProps<Theme>>
