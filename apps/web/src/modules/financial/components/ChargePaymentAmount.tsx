import { Box, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'

import { useChargeLateFeeLines } from '../hooks/use-charge-late-fee-lines'
import { useFinancialFormat } from '../hooks/use-financial-format'
import { styles } from '../styles/charge-payment-amount.styles'
import type { ChargeLateFeeLine, ChargePaymentAmountProps } from '../types/charge'
import { chargeLateFeesOn, hasLateCharges } from '../utils/charge-late-fees'

export function ChargePaymentAmount({ charge, paymentDate }: ChargePaymentAmountProps) {
  const t = useTranslations('charges.lateFees')
  const format = useFinancialFormat()
  const lateFeeLines = useChargeLateFeeLines()
  const due = chargeLateFeesOn(charge, paymentDate)
  if (!due) return null

  const lines: ChargeLateFeeLine[] = [
    { label: t('originalAmount'), value: format.currency(charge.amount) },
    ...(hasLateCharges(due)
      ? lateFeeLines(due, 'paymentTotal')
      : [{ label: t('paymentTotal'), value: format.currency(charge.amount) }]),
  ]
  const lastIndex = lines.length - 1

  return (
    <Box sx={styles.box} aria-label={t('paymentSummary')} role="group">
      <Stack spacing={0.6}>
        {lines.map((line, index) => (
          <Stack key={line.label} direction="row" justifyContent="space-between" spacing={2}>
            <Typography sx={styles.line}>{line.label}</Typography>
            <Typography sx={index === lastIndex ? styles.total : styles.value}>
              {line.value}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  )
}
