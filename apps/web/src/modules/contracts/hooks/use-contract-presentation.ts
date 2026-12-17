import { formats } from '@/i18n/formats'
import { formatCurrency } from '@shared/lib/utils/format'
import { formatContractOption } from '../utils/contract-option-message'
import { useFormatter, useTranslations } from 'next-intl'
import type { ContractPresentation } from '../types/presentation'

export function useContractPresentation(): ContractPresentation {
  const formatter = useFormatter()
  const conditions = useTranslations('contracts.wizard.conditions')
  const detail = useTranslations('contracts.detail')
  const rate = (value: number) => formatter.number(value / 100, formats.number.percentage)
  return {
    date: (value) => formatter.dateTime(new Date(value), { dateStyle: 'short', timeZone: 'UTC' }),
    money: (value) => formatCurrency(value, formatter.number),
    adjustment: (value) => formatContractOption('adjustmentIndexOptions', value, conditions),
    guarantee: (value) => formatContractOption('guaranteeTypeOptions', value, conditions),
    paymentDay: (day) => detail('paymentDay', { day }),
    lateFeeRate: (value) => (value === null ? detail('accountDefault') : rate(value)),
    monthlyInterestRate: (value) =>
      value === null ? detail('accountDefault') : detail('monthlyRate', { rate: rate(value) }),
  }
}
