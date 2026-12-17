import { zodResolver } from '@hookform/resolvers/zod'
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  FormControlLabel,
  FormHelperText,
  Stack,
  Typography,
} from '@mui/material'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { RhfTextField } from '@shared/components/form'

import { useFinancialFormat } from '../hooks/use-financial-format'
import { createWaiveLateFeesSchema } from '../schemas/waive-late-fees-schema'
import { styles } from '../styles/financial-dialog.styles'
import type {
  WaiveLateFeeOptionProps,
  WaiveLateFeesDialogProps,
  WaiveLateFeesFormValues,
} from '../types/charge'
import { FinancialDialogTitle } from './FinancialDialogTitle'

export function WaiveLateFeesDialog(props: WaiveLateFeesDialogProps) {
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{ paper: { sx: styles.paper } }}
    >
      {props.open ? <WaiveLateFeesForm {...props} /> : null}
    </Dialog>
  )
}

function WaiveLateFeeOption({ control, name, label, waived, amount }: WaiveLateFeeOptionProps) {
  const t = useTranslations('charges.waiveDialog')
  if (waived) return <Typography sx={styles.hint}>{t('alreadyWaived', { label })}</Typography>
  if (amount <= 0) return null

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <FormControlLabel
          label={label}
          control={
            <Checkbox
              checked={field.value}
              onChange={(event) => field.onChange(event.target.checked)}
            />
          }
        />
      )}
    />
  )
}

function WaiveLateFeesForm({ charge, pending, onClose, onSubmit }: WaiveLateFeesDialogProps) {
  const t = useTranslations('charges.waiveDialog')
  const format = useFinancialFormat()
  const schema = useMemo(() => createWaiveLateFeesSchema((key) => t(`errors.${key}`)), [t])
  const { control, handleSubmit, formState } = useForm<WaiveLateFeesFormValues>({
    defaultValues: { waiveLateFee: false, waiveInterest: false, reason: '' },
    resolver: zodResolver(schema),
  })
  const lateFees = charge.lateFees
  if (!lateFees) return null

  return (
    <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)}>
      <FinancialDialogTitle title={t('title')} closeLabel={t('cancel')} onClose={onClose} />
      <DialogContent sx={styles.content}>
        <Stack spacing={1.5}>
          <Typography sx={styles.hint}>{t('description')}</Typography>
          <Box>
            <WaiveLateFeeOption
              control={control}
              name="waiveLateFee"
              waived={lateFees.lateFeeWaived}
              amount={lateFees.lateFee}
              label={t('lateFee', {
                rate: format.rate(lateFees.lateFeeRate),
                amount: format.currency(lateFees.lateFee),
              })}
            />
            <WaiveLateFeeOption
              control={control}
              name="waiveInterest"
              waived={lateFees.interestWaived}
              amount={lateFees.interest}
              label={t('interest', {
                rate: format.rate(lateFees.monthlyInterestRate),
                amount: format.currency(lateFees.interest),
              })}
            />
            {formState.errors.waiveLateFee ? (
              <FormHelperText error>{formState.errors.waiveLateFee.message}</FormHelperText>
            ) : null}
          </Box>
          <RhfTextField
            control={control}
            name="reason"
            label={t('reason')}
            multiline
            minRows={3}
            fullWidth
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={styles.actions}>
        <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button type="submit" variant="contained" disabled={pending}>
          {t('confirm')}
        </Button>
      </DialogActions>
    </Box>
  )
}
