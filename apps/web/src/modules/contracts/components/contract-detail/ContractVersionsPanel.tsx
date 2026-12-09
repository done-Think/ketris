'use client'

import { Alert, Button, CircularProgress, Stack, Typography } from '@mui/material'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { formatCurrency } from '@shared/lib/utils/format'
import { useContractVersions } from '../../hooks/use-contracts'
import { contractError } from '../../utils/contract-error'
import { ContractDetailPanel } from './ContractDetailPanel'

const guaranteeTypes = ['GUARANTOR', 'DEPOSIT', 'SURETY_BOND', 'CAPITALIZATION_BOND'] as const
const isGuaranteeType = (value: string): value is (typeof guaranteeTypes)[number] =>
  guaranteeTypes.some((type) => type === value)
const dayOnly = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00.000Z`)

export function ContractVersionsPanel({ contractId }: { contractId: string }) {
  const t = useTranslations('contracts.versions')
  const lifecycle = useTranslations('contracts.lifecycle')
  const errors = useTranslations('contracts.errors')
  const formatter = useFormatter()
  const locale = useLocale()
  const query = useContractVersions(contractId, true)
  const guaranteeLabel = (value: string) =>
    isGuaranteeType(value) ? lifecycle(`guaranteeOptions.${value}`) : value
  const money = (value: number) => formatCurrency(value, locale)
  const date = (value: string) => formatter.dateTime(dayOnly(value), { dateStyle: 'short' })
  return (
    <ContractDetailPanel title={t('title')}>
      <Stack spacing={2}>
        {query.isPending && <CircularProgress size={24} />}
        {query.isError && (
          <Alert
            severity="error"
            action={<Button onClick={() => query.refetch()}>{t('retry')}</Button>}
          >
            {contractError(query.error, errors)}
          </Alert>
        )}
        {query.data?.items.length === 0 && <Typography>{t('empty')}</Typography>}
        {query.data?.items.map((entry) => (
          <Stack key={entry.id} spacing={0.5}>
            <Typography variant="subtitle2">
              {t('entry', { version: entry.version, kind: t(`kinds.${entry.kind}`) })}
            </Typography>
            <Typography variant="body2">
              {t('effective', { date: date(entry.effectiveDate) })}
              {entry.actor ? ` · ${entry.actor.name}` : ''}
            </Typography>
            {entry.before.amount !== entry.after.amount && (
              <Typography variant="body2">
                {t('rent', { from: money(entry.before.amount), to: money(entry.after.amount) })}
              </Typography>
            )}
            {entry.before.endDate !== entry.after.endDate && (
              <Typography variant="body2">
                {t('end', { from: date(entry.before.endDate), to: date(entry.after.endDate) })}
              </Typography>
            )}
            {entry.before.guaranteeType !== entry.after.guaranteeType && (
              <Typography variant="body2">
                {t('guarantee', {
                  from: guaranteeLabel(entry.before.guaranteeType),
                  to: guaranteeLabel(entry.after.guaranteeType),
                })}
              </Typography>
            )}
            {entry.penaltyAmount !== null && (
              <Typography variant="body2">
                {t('penalty', { amount: money(entry.penaltyAmount) })}
              </Typography>
            )}
            {entry.reason && <Typography variant="body2">{entry.reason}</Typography>}
          </Stack>
        ))}
      </Stack>
    </ContractDetailPanel>
  )
}
