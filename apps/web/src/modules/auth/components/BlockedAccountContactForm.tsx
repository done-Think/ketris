'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Box, Button, CircularProgress, Stack } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'

import { RhfTextField } from '@shared/components/form'
import { authPrimaryButtonSx, authTextFieldSx } from '@shared/components/form/auth-form.styles'
import { AuthFormField } from '@shared/components/form/AuthFormField'
import { componentText } from '@shared/theme/tokens'

import { useBlockedAccountContact } from '../hooks/use-blocked-account-contact'
import { createBlockedContactSchema } from '../schemas/blocked-contact-schema'
import { styles } from '../styles/login-blocked-account.styles'
import type {
  BlockedAccountContactFormProps,
  BlockedContactFormValues,
} from '../types/blocked-account'

export function BlockedAccountContactForm({ contactToken }: BlockedAccountContactFormProps) {
  const t = useTranslations('auth.login.blocked')
  const validation = useTranslations('validation')
  const { send, sent, isPending, errorCode } = useBlockedAccountContact(contactToken)
  const schema = useMemo(
    () =>
      createBlockedContactSchema((key) =>
        key === 'required' ? validation('required') : t(`form.${key}`),
      ),
    [t, validation],
  )
  const { control, handleSubmit } = useForm<BlockedContactFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { subject: '', message: '' },
  })

  if (sent)
    return (
      <Alert severity="success" sx={styles.form}>
        {t('sent')}
      </Alert>
    )

  if (errorCode === 'BLOCKED_CONTACT_TOKEN_INVALID')
    return (
      <Alert severity="warning" sx={styles.form}>
        {t('expired')}
      </Alert>
    )

  const errorMessage =
    errorCode === 'BLOCKED_CONTACT_LIMIT_REACHED'
      ? t('limitReached')
      : errorCode === 'ACCOUNT_NOT_BLOCKED'
        ? t('notBlocked')
        : errorCode
          ? t('sendError')
          : null

  return (
    <Box
      component="form"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        await send(values).catch(() => undefined)
      })}
      sx={styles.form}
    >
      <Stack spacing={{ xs: 1.5, md: 1.75 }}>
        {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
        <AuthFormField
          htmlFor="blocked-contact-subject"
          label={t('form.subject')}
          labelSx={componentText.authBody}
        >
          <RhfTextField
            id="blocked-contact-subject"
            control={control}
            name="subject"
            fullWidth
            sx={authTextFieldSx}
          />
        </AuthFormField>
        <AuthFormField
          htmlFor="blocked-contact-message"
          label={t('form.message')}
          labelSx={componentText.authBody}
        >
          <RhfTextField
            id="blocked-contact-message"
            control={control}
            name="message"
            multiline
            minRows={4}
            fullWidth
            sx={authTextFieldSx}
          />
        </AuthFormField>
        <Button
          type="submit"
          variant="contained"
          disabled={isPending}
          sx={authPrimaryButtonSx}
          startIcon={isPending ? <CircularProgress size={18} color="inherit" /> : null}
        >
          {t('form.submit')}
        </Button>
      </Stack>
    </Box>
  )
}
