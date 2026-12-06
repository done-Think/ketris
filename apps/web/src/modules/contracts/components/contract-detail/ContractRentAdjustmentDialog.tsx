'use client'

import { useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material'
import { useTranslations } from 'next-intl'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { RhfMoneyField, RhfTextField } from '@shared/components/form'
import type {
  ContractRentAdjustmentDialogProps,
  ContractRentAdjustmentFormValues,
} from '../../types/workflow'
import { contractError } from '../../utils/contract-error'

const day = (value: string) => value.slice(0, 10)

export function ContractRentAdjustmentDialog({
  contract,
  pending,
  error,
  onClose,
  onConfirm,
}: ContractRentAdjustmentDialogProps) {
  const t = useTranslations('contracts.rentAdjustment')
  const errors = useTranslations('contracts.errors')
  const start = day(contract.startDate)
  const end = day(contract.endDate)
  const schema = useMemo(
    () =>
      z.object({
        amount: z
          .number()
          .min(0.01, t('amountRequired'))
          .refine((value) => value !== contract.amount, t('amountSame')),
        effectiveFrom: z
          .string()
          .min(1, t('dateRequired'))
          .refine((value) => value >= start && value <= end, t('dateOutOfPeriod')),
        reason: z.string().trim().max(1000, t('reasonTooLong')),
      }),
    [t, contract.amount, start, end],
  )
  const { control, handleSubmit } = useForm<ContractRentAdjustmentFormValues>({
    defaultValues: { amount: contract.amount, effectiveFrom: '', reason: '' },
    resolver: zodResolver(schema),
  })
  return (
    <Dialog open onClose={pending ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">{t('notice')}</Alert>
          <RhfMoneyField
            control={control}
            name="amount"
            label={t('amount')}
            disabled={pending}
            fullWidth
          />
          <RhfTextField
            control={control}
            name="effectiveFrom"
            label={t('effectiveFrom')}
            type="date"
            disabled={pending}
            helperText={t('effectiveFromHelp')}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: start, max: end },
            }}
            fullWidth
          />
          <Controller
            name="reason"
            control={control}
            render={({ field, fieldState }) => (
              <TextField
                {...field}
                multiline
                minRows={2}
                label={t('reason')}
                disabled={pending}
                error={Boolean(fieldState.error)}
                helperText={fieldState.error?.message ?? t('reasonHelp')}
              />
            )}
          />
          {Boolean(error) && <Alert severity="error">{contractError(error, errors)}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={pending} onClick={onClose}>
          {t('back')}
        </Button>
        <Button
          variant="contained"
          disabled={pending}
          onClick={handleSubmit((values) => onConfirm(values))}
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
