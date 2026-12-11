'use client'

import { Alert, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import type { InspectionDifference } from '../../../types/inspection'

export function InspectionDifferences({ differences }: { differences: InspectionDifference[] }) {
  const t = useTranslations('contracts.inspections.comparison')
  const conditions = useTranslations('contracts.inspections.conditions')
  const label = (value: InspectionDifference['entryCondition']) => (value ? conditions(value) : '-')
  return (
    <Stack spacing={1} data-cy="inspection-differences">
      <Typography variant="subtitle1">{t('title')}</Typography>
      {differences.length === 0 && <Alert severity="success">{t('none')}</Alert>}
      {differences.map((difference) => (
        <Alert
          key={`${difference.room}|${difference.name}`}
          severity={difference.kind === 'IMPROVED' ? 'info' : 'warning'}
        >
          {t('entry', {
            room: difference.room,
            name: difference.name,
            kind: t(`kinds.${difference.kind}`),
            from: label(difference.entryCondition),
            to: label(difference.exitCondition),
          })}
        </Alert>
      ))}
    </Stack>
  )
}
