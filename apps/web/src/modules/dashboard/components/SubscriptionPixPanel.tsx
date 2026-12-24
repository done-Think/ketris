'use client'

import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'

import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { formatCurrency } from '@shared/lib/utils/format'

import { styles } from '../styles/tenant-subscription.styles'
import type { SubscriptionPixPanelProps } from '../types/tenant-plan'

export function SubscriptionPixPanel({ pix }: SubscriptionPixPanelProps) {
  const t = useTranslations('dashboard.plan.pix')
  const format = useFormatter()
  const { enqueueSnackbar } = useSnackbar()

  if (!pix) return <Alert severity="info">{t('preparing')}</Alert>

  const copyPayload = async () => {
    try {
      await navigator.clipboard.writeText(pix.payload)
      enqueueSnackbar(t('copied'), { variant: 'success' })
    } catch {
      enqueueSnackbar(t('copyError'), { variant: 'error' })
    }
  }

  return (
    <DashboardPanel>
      <Box sx={styles.pixBody}>
        <Box
          component="img"
          src={`data:image/png;base64,${pix.encodedImage}`}
          alt={t('qrCodeAlt')}
          sx={styles.pixImage}
        />
        <Stack spacing={1.2}>
          <Typography variant="subtitle1" fontWeight={700}>
            {t('title', { value: formatCurrency(pix.value, format.number) })}
          </Typography>
          <Typography color="text.secondary">{t('waiting')}</Typography>
          <Typography sx={styles.pixPayload}>{pix.payload}</Typography>
          <Box>
            <Button variant="outlined" onClick={copyPayload}>
              {t('copy')}
            </Button>
          </Box>
        </Stack>
      </Box>
    </DashboardPanel>
  )
}
