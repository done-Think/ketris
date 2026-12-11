'use client'

import { Alert, Button, CircularProgress, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useContractInspections, useCreateInspection } from '../../hooks/use-contract-inspections'
import type { InspectionKind } from '../../types/inspection'
import { contractError } from '../../utils/contract-error'
import { ContractDetailPanel } from './ContractDetailPanel'
import { InspectionCard } from './inspections/InspectionCard'
import { InspectionDifferences } from './inspections/InspectionDifferences'

const kinds: InspectionKind[] = ['ENTRY', 'EXIT']

export function ContractInspectionsPanel({
  contractId,
  contractStatus,
}: {
  contractId: string
  contractStatus: string
}) {
  const t = useTranslations('contracts.inspections')
  const errors = useTranslations('contracts.errors')
  const query = useContractInspections(contractId, true)
  const create = useCreateInspection(contractId)
  const data = query.data

  const canStart = (kind: InspectionKind) =>
    Boolean(data?.canManage) &&
    !data?.inspections.some((inspection) => inspection.kind === kind) &&
    (kind === 'ENTRY'
      ? ['SIGNED', 'ACTIVE', 'CLOSED'].includes(contractStatus)
      : ['ACTIVE', 'CLOSED'].includes(contractStatus))

  return (
    <ContractDetailPanel title={t('title')}>
      <Stack spacing={3}>
        {query.isPending && <CircularProgress size={24} />}
        {query.isError && (
          <Alert
            severity="error"
            action={<Button onClick={() => query.refetch()}>{t('retry')}</Button>}
          >
            {contractError(query.error, errors)}
          </Alert>
        )}
        {create.isError && <Alert severity="error">{contractError(create.error, errors)}</Alert>}
        {data && data.inspections.length === 0 && !data.canManage && (
          <Typography>{t('empty')}</Typography>
        )}
        {data?.inspections.map((inspection) => (
          <InspectionCard
            key={inspection.id}
            contractId={contractId}
            inspection={inspection}
            canManage={data.canManage}
            canAcknowledge={data.viewerCanAcknowledge.includes(inspection.id)}
          />
        ))}
        {data?.differences && <InspectionDifferences differences={data.differences} />}
        {kinds.filter(canStart).map((kind) => (
          <Button
            key={kind}
            variant="outlined"
            disabled={create.isPending}
            onClick={() => create.mutate({ kind })}
          >
            {t(`start.${kind}`)}
          </Button>
        ))}
      </Stack>
    </ContractDetailPanel>
  )
}
