import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined'
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined'
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded'
import { Box } from '@mui/material'
import { useTranslations } from 'next-intl'

import { useFinancialFormat } from '../hooks/use-financial-format'
import { styles } from '../styles/owner-statement.styles'
import type { OwnerStatementKpisProps } from '../types/owner-statement'
import { Metric } from './Metric'

export function OwnerStatementKpis({ totals }: OwnerStatementKpisProps) {
  const t = useTranslations('charges.ownerStatement.kpis')
  const format = useFinancialFormat()

  return (
    <Box sx={styles.kpis}>
      <Metric
        label={t('received')}
        value={format.currency(totals.received)}
        icon={<AccountBalanceWalletOutlinedIcon />}
        tone="success"
      />
      <Metric
        label={t('lateFees')}
        value={format.currency(totals.lateFees)}
        icon={<TrendingUpRoundedIcon />}
        tone="success"
      />
      <Metric
        label={t('open')}
        value={format.currency(totals.open)}
        icon={<PendingActionsOutlinedIcon />}
        tone="warning"
      />
    </Box>
  )
}
