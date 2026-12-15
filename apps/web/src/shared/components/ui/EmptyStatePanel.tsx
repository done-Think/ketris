import AddRoundedIcon from '@mui/icons-material/AddRounded'
import { Box, Button, Stack, Typography } from '@mui/material'

import { styles } from '@shared/styles/empty-state-panel.styles'
import type { EmptyStatePanelProps } from '@shared/types/empty-state-panel'

export function EmptyStatePanel({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStatePanelProps) {
  return (
    <Stack alignItems="center" justifyContent="center" spacing={1.6} sx={styles.stack}>
      <Box sx={styles.icon}>{icon}</Box>
      <Box sx={styles.text}>
        <Typography component="h2" sx={styles.title}>
          {title}
        </Typography>
        <Typography sx={styles.description}>{description}</Typography>
      </Box>
      {actionLabel && onAction ? (
        <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </Stack>
  )
}
