'use client'

import { useState } from 'react'
import { Alert, Button, Divider, Stack, TextField, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import {
  useAcknowledgeInspection,
  useCompleteInspection,
  useInspectionItemActions,
} from '../../../hooks/use-contract-inspections'
import type { Inspection } from '../../../types/inspection'
import { contractError } from '../../../utils/contract-error'
import { InspectionItemForm } from './InspectionItemForm'
import { InspectionItemRow } from './InspectionItemRow'

interface InspectionCardProps {
  contractId: string
  inspection: Inspection
  canManage: boolean
  canAcknowledge: boolean
}

export function InspectionCard({
  contractId,
  inspection,
  canManage,
  canAcknowledge,
}: InspectionCardProps) {
  const t = useTranslations('contracts.inspections')
  const errors = useTranslations('contracts.errors')
  const formatter = useFormatter()
  const actions = useInspectionItemActions(contractId, inspection.id)
  const complete = useCompleteInspection(contractId, inspection.id)
  const acknowledge = useAcknowledgeInspection(contractId, inspection.id)
  const [disagreeing, setDisagreeing] = useState(false)
  const [comment, setComment] = useState('')

  const editable = canManage && inspection.status === 'DRAFT'
  const busy =
    actions.add.isPending ||
    actions.remove.isPending ||
    actions.addPhoto.isPending ||
    actions.removePhoto.isPending
  const failure = [
    actions.add,
    actions.remove,
    actions.addPhoto,
    actions.removePhoto,
    complete,
    acknowledge,
  ].find((mutation) => mutation.isError)?.error
  const rooms = [...new Set(inspection.items.map((item) => item.room))]

  return (
    <Stack spacing={2} data-cy={`inspection-${inspection.kind.toLowerCase()}`}>
      <Typography variant="subtitle1">{t(`kinds.${inspection.kind}`)}</Typography>
      <Typography variant="body2">
        {inspection.status === 'COMPLETED' && inspection.completedAt
          ? t('completedAt', {
              date: formatter.dateTime(new Date(inspection.completedAt), { dateStyle: 'short' }),
            })
          : t('draft')}
      </Typography>
      {inspection.notes && <Typography variant="body2">{inspection.notes}</Typography>}
      {failure ? <Alert severity="error">{contractError(failure, errors)}</Alert> : null}
      {inspection.items.length === 0 && <Typography variant="body2">{t('noItems')}</Typography>}
      {rooms.map((room) => (
        <Stack key={room} spacing={1.5}>
          <Divider textAlign="left">{room}</Divider>
          {inspection.items
            .filter((item) => item.room === room)
            .map((item) => (
              <InspectionItemRow
                key={item.id}
                item={item}
                editable={editable}
                busy={busy}
                onRemove={() => actions.remove.mutate(item.id)}
                onAddPhoto={(file) => actions.addPhoto.mutate({ itemId: item.id, file })}
                onRemovePhoto={(photoId) =>
                  actions.removePhoto.mutate({ itemId: item.id, photoId })
                }
              />
            ))}
        </Stack>
      ))}
      {editable && (
        <>
          <Divider />
          <InspectionItemForm
            rooms={rooms}
            pending={actions.add.isPending}
            onSubmit={(payload) => actions.add.mutateAsync(payload)}
          />
          <Button
            variant="contained"
            disabled={inspection.items.length === 0 || complete.isPending || busy}
            onClick={() => complete.mutate()}
          >
            {t('complete')}
          </Button>
        </>
      )}
      {inspection.status === 'COMPLETED' && (
        <Stack spacing={1}>
          <Typography variant="body2">{t('reportAttached')}</Typography>
          {inspection.acknowledgements.map((entry) => (
            <Typography key={entry.userId} variant="body2">
              {t(entry.agreed ? 'acknowledgedAgreed' : 'acknowledgedDisagreed', {
                role: t(`roles.${entry.role}`),
              })}
              {entry.comment ? `: ${entry.comment}` : ''}
            </Typography>
          ))}
          {inspection.pendingAcknowledgements.length > 0 && (
            <Typography variant="body2">
              {t('pending', {
                roles: inspection.pendingAcknowledgements
                  .map((role) => t(`roles.${role}`))
                  .join(', '),
              })}
            </Typography>
          )}
        </Stack>
      )}
      {canAcknowledge && (
        <Stack spacing={1}>
          {disagreeing && (
            <TextField
              label={t('disagreeReason')}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              multiline
              minRows={2}
              size="small"
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />
          )}
          <Stack direction="row" spacing={1}>
            {!disagreeing && (
              <Button
                variant="contained"
                disabled={acknowledge.isPending}
                onClick={() => acknowledge.mutate({ agreed: true })}
              >
                {t('agree')}
              </Button>
            )}
            <Button
              variant="outlined"
              color="error"
              disabled={acknowledge.isPending || (disagreeing && comment.trim() === '')}
              onClick={() =>
                disagreeing ? acknowledge.mutate({ agreed: false, comment }) : setDisagreeing(true)
              }
            >
              {disagreeing ? t('sendDisagreement') : t('disagree')}
            </Button>
          </Stack>
        </Stack>
      )}
    </Stack>
  )
}
