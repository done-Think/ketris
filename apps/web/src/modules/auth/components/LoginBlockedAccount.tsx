'use client'

import BlockOutlined from '@mui/icons-material/BlockOutlined'
import { Box, Button, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { authPrimaryButtonSx } from '@shared/components/form/auth-form.styles'

import { styles } from '../styles/login-blocked-account.styles'
import type { LoginBlockedAccountProps } from '../types/blocked-account'
import { BlockedAccountContactForm } from './BlockedAccountContactForm'

export function LoginBlockedAccount({ contactToken, onBack }: LoginBlockedAccountProps) {
  const t = useTranslations('auth.login.blocked')
  const [contactOpen, setContactOpen] = useState(false)

  return (
    <Box sx={styles.root}>
      <Box sx={styles.iconBox}>
        <BlockOutlined sx={styles.icon} />
      </Box>
      <Typography variant="h3" sx={styles.title}>
        {t('title')}
      </Typography>
      <Typography color="text.secondary" sx={styles.description}>
        {t('description')}
      </Typography>
      {contactOpen ? (
        <BlockedAccountContactForm contactToken={contactToken} />
      ) : (
        <Stack spacing={1.5} sx={styles.actions}>
          <Button variant="contained" onClick={() => setContactOpen(true)} sx={authPrimaryButtonSx}>
            {t('contact')}
          </Button>
        </Stack>
      )}
      <Button variant="text" onClick={onBack} sx={styles.backButton}>
        {t('back')}
      </Button>
    </Box>
  )
}
