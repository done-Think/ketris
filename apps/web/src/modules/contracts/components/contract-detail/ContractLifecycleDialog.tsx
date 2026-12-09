'use client'

import { useMemo } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material'
import { useTranslations } from 'next-intl'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { RhfMoneyField, RhfTextField } from '@shared/components/form'
import type {
  ContractLifecycleDialogProps,
  ContractLifecycleFormValues,
} from '../../types/workflow'
import { contractError } from '../../utils/contract-error'

const day = (value: string) => value.slice(0, 10)
const guaranteeTypes = ['GUARANTOR', 'DEPOSIT', 'SURETY_BOND', 'CAPITALIZATION_BOND'] as const

export function ContractLifecycleDialog({
  mode,
  contract,
  pending,
  error,
  onClose,
  onConfirm,
}: ContractLifecycleDialogProps) {
  const t = useTranslations('contracts.lifecycle')
  const errors = useTranslations('contracts.errors')
  const start = day(contract.startDate)
  const end = day(contract.endDate)
  const schema = useMemo(
    () =>
      z
        .object({
          endDate: z.string(),
          amount: z.number(),
          effectiveFrom: z.string(),
          guaranteeType: z.string(),
          documentId: z.string(),
          exitDate: z.string(),
          penaltyMonths: z
            .number()
            .min(0, t('penaltyMonthsInvalid'))
            .max(12, t('penaltyMonthsInvalid')),
          chargePenalty: z.boolean(),
          reason: z.string().trim().max(1000, t('reasonTooLong')),
        })
        .superRefine((values, context) => {
          const fail = (path: keyof ContractLifecycleFormValues, message: string) =>
            context.addIssue({ code: 'custom', path: [path], message })
          if (mode === 'renewal') {
            if (!values.endDate) fail('endDate', t('endDateRequired'))
            else if (values.endDate <= end) fail('endDate', t('endDateAfterCurrent'))
            if (values.amount < 0.01) fail('amount', t('amountRequired'))
          }
          if (mode === 'amendment') {
            const amountChanged = values.amount !== contract.amount
            const guaranteeChanged = values.guaranteeType !== contract.guaranteeType
            if (!amountChanged && !guaranteeChanged && !values.documentId)
              fail('amount', t('nothingChanged'))
            if (amountChanged && values.amount < 0.01) fail('amount', t('amountRequired'))
            if (amountChanged && !values.effectiveFrom) fail('effectiveFrom', t('dateRequired'))
            if (
              amountChanged &&
              values.effectiveFrom &&
              (values.effectiveFrom < start || values.effectiveFrom > end)
            )
              fail('effectiveFrom', t('dateOutOfPeriod'))
            if (!values.reason.trim()) fail('reason', t('reasonRequired'))
          }
          if (mode === 'termination') {
            if (!values.exitDate) fail('exitDate', t('exitDateRequired'))
            else if (values.exitDate < start) fail('exitDate', t('exitDateBeforeStart'))
            if (!values.reason.trim()) fail('reason', t('reasonRequired'))
          }
        }),
    [t, mode, contract.amount, contract.guaranteeType, start, end],
  )
  const { control, handleSubmit } = useForm<ContractLifecycleFormValues>({
    defaultValues: {
      endDate: '',
      amount: contract.amount,
      effectiveFrom: '',
      guaranteeType: contract.guaranteeType,
      documentId: '',
      exitDate: '',
      penaltyMonths: 3,
      chargePenalty: true,
      reason: '',
    },
    resolver: zodResolver(schema),
  })
  return (
    <Dialog open onClose={pending ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity={mode === 'termination' ? 'warning' : 'info'}>
            {t(`${mode}.notice`)}
          </Alert>
          {mode === 'renewal' && (
            <RhfTextField
              control={control}
              name="endDate"
              label={t('endDate')}
              type="date"
              disabled={pending}
              helperText={t('endDateHelp', { date: end.split('-').reverse().join('/') })}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: end } }}
              fullWidth
            />
          )}
          {mode !== 'termination' && (
            <RhfMoneyField
              control={control}
              name="amount"
              label={t(mode === 'renewal' ? 'newRent' : 'amount')}
              disabled={pending}
              fullWidth
            />
          )}
          {mode === 'amendment' && (
            <>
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
                name="guaranteeType"
                control={control}
                render={({ field }) => (
                  <TextField {...field} select label={t('guarantee')} disabled={pending}>
                    {guaranteeTypes.map((type) => (
                      <MenuItem key={type} value={type}>
                        {t(`guaranteeOptions.${type}`)}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Controller
                name="documentId"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    select
                    label={t('document')}
                    disabled={pending}
                    helperText={t('documentHelp')}
                  >
                    <MenuItem value="">{t('noDocument')}</MenuItem>
                    {contract.documents.map((document) => (
                      <MenuItem key={document.id} value={document.id}>
                        {document.name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
            </>
          )}
          {mode === 'termination' && (
            <>
              <RhfTextField
                control={control}
                name="exitDate"
                label={t('exitDate')}
                type="date"
                disabled={pending}
                helperText={t('exitDateHelp')}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: start } }}
                fullWidth
              />
              <RhfTextField
                control={control}
                name="penaltyMonths"
                label={t('penaltyMonths')}
                type="number"
                disabled={pending}
                helperText={t('penaltyMonthsHelp')}
                slotProps={{ htmlInput: { min: 0, max: 12, step: 0.5 } }}
                fullWidth
              />
              <Controller
                name="chargePenalty"
                control={control}
                render={({ field }) => (
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={field.value}
                        onChange={(event) => field.onChange(event.target.checked)}
                        disabled={pending}
                      />
                    }
                    label={t('chargePenalty')}
                  />
                )}
              />
            </>
          )}
          <Controller
            name="reason"
            control={control}
            render={({ field, fieldState }) => (
              <TextField
                {...field}
                multiline
                minRows={2}
                label={t(mode === 'renewal' ? 'reasonOptional' : 'reason')}
                disabled={pending}
                error={Boolean(fieldState.error)}
                helperText={fieldState.error?.message}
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
          color={mode === 'termination' ? 'error' : 'primary'}
          disabled={pending}
          onClick={handleSubmit((values) => onConfirm(values))}
        >
          {t(`${mode}.confirm`)}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
