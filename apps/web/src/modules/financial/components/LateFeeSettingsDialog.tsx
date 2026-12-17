import { zodResolver } from '@hookform/resolvers/zod'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  InputAdornment,
  Stack,
  Typography,
} from '@mui/material'
import { useLocale, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { RhfTextField } from '@shared/components/form'
import { parseRateText, rateToText } from '@shared/schemas/late-fee-rate-schema'

import { useLateFeeSettings, useUpdateLateFeeSettings } from '../hooks/use-financial'
import { useFinancialError } from '../hooks/use-financial-error'
import { createLateFeeSettingsSchema } from '../schemas/late-fee-settings-schema'
import { styles } from '../styles/financial-dialog.styles'
import { styles as settingsStyles } from '../styles/late-fee-settings-dialog.styles'
import type {
  LateFeeRateFieldProps,
  LateFeeSettingsContentProps,
  LateFeeSettingsDialogProps,
  LateFeeSettingsFormProps,
  LateFeeSettingsFormValues,
} from '../types/late-fee-settings'
import { FinancialDialogTitle } from './FinancialDialogTitle'

export function LateFeeSettingsDialog({ open, onClose }: LateFeeSettingsDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{ paper: { sx: styles.paper } }}
    >
      {open ? <LateFeeSettingsContent onClose={onClose} /> : null}
    </Dialog>
  )
}

function LateFeeSettingsContent({ onClose }: LateFeeSettingsContentProps) {
  const t = useTranslations('charges.lateFeeDialog')
  const locale = useLocale()
  const settings = useLateFeeSettings()

  if (settings.data) {
    return (
      <LateFeeSettingsForm
        values={{
          lateFeeRate: rateToText(settings.data.lateFeeRate, locale),
          monthlyInterestRate: rateToText(settings.data.monthlyInterestRate, locale),
        }}
        onClose={onClose}
      />
    )
  }

  return (
    <>
      <FinancialDialogTitle title={t('title')} closeLabel={t('cancel')} onClose={onClose} />
      <DialogContent sx={styles.content}>
        {settings.isError ? (
          <Alert severity="error">{t('loadFailed')}</Alert>
        ) : (
          <Box sx={settingsStyles.loading}>
            <CircularProgress aria-label={t('loading')} />
          </Box>
        )}
      </DialogContent>
    </>
  )
}

function LateFeeRateField({ control, name, label, hint }: LateFeeRateFieldProps) {
  return (
    <RhfTextField
      control={control}
      name={name}
      label={label}
      helperText={hint}
      fullWidth
      inputProps={{ inputMode: 'decimal' }}
      slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
    />
  )
}

function LateFeeSettingsForm({ values, onClose }: LateFeeSettingsFormProps) {
  const t = useTranslations('charges.lateFeeDialog')
  const errorT = useTranslations('charges.lateFeeDialog.errors')
  const feedbackT = useTranslations('charges.feedback')
  const { enqueueSnackbar } = useSnackbar()
  const errorMessage = useFinancialError()
  const updateSettings = useUpdateLateFeeSettings()
  const schema = useMemo(() => createLateFeeSettingsSchema((key) => errorT(key)), [errorT])
  const { control, handleSubmit } = useForm<LateFeeSettingsFormValues>({
    defaultValues: values,
    resolver: zodResolver(schema),
  })
  const submit = (form: LateFeeSettingsFormValues) =>
    updateSettings.mutate(
      {
        lateFeeRate: parseRateText(form.lateFeeRate) ?? 0,
        monthlyInterestRate: parseRateText(form.monthlyInterestRate) ?? 0,
      },
      {
        onSuccess: () => {
          onClose()
          enqueueSnackbar(feedbackT('lateFeeSettingsSaved'), { variant: 'success' })
        },
        onError: (error) =>
          enqueueSnackbar(errorMessage(error, 'lateFeeSettingsFailed'), { variant: 'error' }),
      },
    )

  return (
    <Box component="form" noValidate onSubmit={handleSubmit(submit)}>
      <FinancialDialogTitle title={t('title')} closeLabel={t('cancel')} onClose={onClose} />
      <DialogContent sx={styles.content}>
        <Stack spacing={2}>
          <Typography sx={styles.hint}>{t('description')}</Typography>
          <LateFeeRateField
            control={control}
            name="lateFeeRate"
            label={t('lateFeeRate')}
            hint={t('lateFeeRateHint')}
          />
          <LateFeeRateField
            control={control}
            name="monthlyInterestRate"
            label={t('monthlyInterestRate')}
            hint={t('monthlyInterestRateHint')}
          />
          <Typography sx={styles.hint}>{t('contractsNotice')}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={styles.actions}>
        <Button type="button" variant="outlined" color="secondary" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button type="submit" variant="contained" disabled={updateSettings.isPending}>
          {t('save')}
        </Button>
      </DialogActions>
    </Box>
  )
}
