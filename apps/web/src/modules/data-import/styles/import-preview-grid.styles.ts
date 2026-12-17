import type { SxProps, Theme } from '@mui/material'

export const styles = {
  grid: {
    '& .MuiDataGrid-cell': { py: 1, alignItems: 'center', display: 'flex' },
  },
  issues: { py: 0.5 },
  issue: { fontSize: 13, color: 'error.main', whiteSpace: 'normal' },
  record: { whiteSpace: 'normal', overflowWrap: 'anywhere', minWidth: 0 },
} satisfies Record<string, SxProps<Theme>>
