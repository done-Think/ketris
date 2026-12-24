import type { SxProps, Theme } from '@mui/material'
import { brand, componentText, radius } from '@shared/theme/tokens'

export const styles = {
  root: { textAlign: 'center', mt: 4 },
  iconBox: {
    width: 52,
    height: 52,
    mx: 'auto',
    display: 'grid',
    placeItems: 'center',
    borderRadius: `${radius.full}px`,
    bgcolor: brand.magenta[50],
  },
  icon: { color: 'primary.main', fontSize: 28 },
  title: { mt: 2, mb: 0.5 },
  description: { maxWidth: 420, mx: 'auto', ...componentText.authBody },
  actions: { mt: 3, maxWidth: 320, mx: 'auto' },
  form: { mt: 3, textAlign: 'left' },
  backButton: { color: 'text.secondary', ...componentText.authCompactBody },
} satisfies Record<string, SxProps<Theme>>
