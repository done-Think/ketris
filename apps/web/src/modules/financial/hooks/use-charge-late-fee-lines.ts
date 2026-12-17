import { useTranslations } from 'next-intl'
import { useCallback } from 'react'

import type { ChargeLateFeeLine, ChargeLateFeeTotalKey } from '../types/charge'
import type { ApiChargeLateFees } from '../types/service'
import { useFinancialFormat } from './use-financial-format'

export function useChargeLateFeeLines() {
  const t = useTranslations('charges.lateFees')
  const format = useFinancialFormat()

  return useCallback(
    (lateFees: ApiChargeLateFees, totalKey: ChargeLateFeeTotalKey): ChargeLateFeeLine[] => [
      {
        label: t('lateFee', { rate: format.rate(lateFees.lateFeeRate) }),
        value: lateFees.lateFeeWaived ? t('lateFeeWaived') : format.currency(lateFees.lateFee),
      },
      {
        label: t('interest', {
          rate: format.rate(lateFees.monthlyInterestRate),
          days: lateFees.daysLate,
        }),
        value: lateFees.interestWaived ? t('interestWaived') : format.currency(lateFees.interest),
      },
      { label: t(totalKey), value: format.currency(lateFees.total) },
    ],
    [t, format],
  )
}
