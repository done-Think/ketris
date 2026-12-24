'use client'

import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined'
import { useFormatter, useTranslations } from 'next-intl'

import { DashboardPanel } from '@shared/components/ui/DashboardPanel'
import { formatCurrency } from '@shared/lib/utils/format'

import { styles } from '../styles/tenant-subscription.styles'
import type { SubscriptionCardPanelProps } from '../types/tenant-plan'

export function SubscriptionCardPanel({ checkout }: SubscriptionCardPanelProps) {
  const t = useTranslations('dashboard.plan.card')
  const format = useFormatter()

  if (!checkout) return <Alert severity="info">{t('preparing')}</Alert>

  return (
    <DashboardPanel>
      <Stack spacing={1.2} sx={styles.cardBody}>
        <Typography variant="subtitle1" fontWeight={700}>
          {t('title', { value: formatCurrency(checkout.value, format.number) })}
        </Typography>
        <Typography color="text.secondary">{t('description')}</Typography>
        <Box>
          <Button
            variant="outlined"
            href={checkout.url}
            target="_blank"
            rel="noreferrer"
            endIcon={<OpenInNewOutlinedIcon />}
          >
            {t('open')}
          </Button>
        </Box>
        <Typography color="text.secondary">{t('waiting')}</Typography>
      </Stack>
    </DashboardPanel>
  )
}
