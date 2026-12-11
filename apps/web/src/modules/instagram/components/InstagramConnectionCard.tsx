'use client'

import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import InstagramIcon from '@mui/icons-material/Instagram'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import {
  useConnectInstagram,
  useDisconnectInstagram,
  useInstagramConnection,
} from '../hooks/use-instagram'
import { useInstagramOAuthResult } from '../hooks/use-instagram-oauth-result'
import { styles } from '../styles/instagram-connection-card.styles'
import { canConnectInstagram } from '../utils/instagram-access'

export function InstagramConnectionCard() {
  const { data: session } = useSession()
  return canConnectInstagram(session?.role) ? <PersonalInstagramConnectionCard /> : null
}

function PersonalInstagramConnectionCard() {
  const t = useTranslations('properties.instagram')
  const query = useInstagramConnection()
  const connect = useConnectInstagram()
  const disconnect = useDisconnectInstagram()
  const oauthResult = useInstagramOAuthResult()
  const connecting = connect.isPending || connect.isSuccess
  function startConnection() {
    if (connecting) return
    oauthResult.dismiss()
    connect.mutate()
  }
  return (
    <Box sx={styles.root}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} alignItems="center">
          <InstagramIcon color="primary" />
          <Typography sx={styles.title}>{t('connectionTitle')}</Typography>
        </Stack>
        <Typography variant="body2">
          {query.data?.connected
            ? t('connected', { username: query.data.username ?? '' })
            : t('connectionDescription')}
        </Typography>
        {query.data?.expired && <Alert severity="warning">{t('expired')}</Alert>}
        {(oauthResult.failed || connect.isError || query.isError || disconnect.isError) && (
          <Alert severity="error">{t('connectionError')}</Alert>
        )}
        {query.data?.configured === false && <Alert severity="info">{t('unavailable')}</Alert>}
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <Button
            type="button"
            variant="outlined"
            disabled={!query.data?.configured || connecting || disconnect.isPending}
            onClick={startConnection}
          >
            {t(query.data?.connected ? 'reconnect' : 'connect')}
          </Button>
          {query.data?.connected && (
            <Button
              type="button"
              disabled={disconnect.isPending || connecting}
              onClick={() => disconnect.mutate()}
            >
              {t('disconnect')}
            </Button>
          )}
        </Stack>
      </Stack>
    </Box>
  )
}
