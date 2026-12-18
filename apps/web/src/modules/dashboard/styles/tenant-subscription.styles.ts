import type { SxProps, Theme } from '@mui/material'

export const styles = {
  backToProperty: { typography: 'button', alignSelf: 'center', whiteSpace: 'nowrap' },
  options: {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
    gap: 2,
    listStyle: 'none',
    m: 0,
    p: 0,
  },
  option: { height: '100%' },
  optionBody: { p: 2.4, height: '100%', display: 'flex', flexDirection: 'column', gap: 1.2 },
  optionPrice: { typography: 'h5', fontWeight: 700 },
  optionDetail: { color: 'text.secondary', typography: 'body2' },
  optionAction: { mt: 'auto', pt: 1 },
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
