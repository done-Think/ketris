'use client'

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Switch,
  Typography,
} from '@mui/material'
import { useTranslations } from 'next-intl'

import { useNotificationPreferences } from '../hooks/use-notification-preferences'
import type { NotificationPreferenceApi } from '../types/notification'

export function NotificationPreferencesDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const t = useTranslations('dashboard.notificationsCenter.preferences')
  const { preferences, save } = useNotificationPreferences(open)

  const toggle = (preference: NotificationPreferenceApi, channel: 'inApp' | 'email') =>
    save.mutate({ ...preference, [channel]: !preference[channel] })

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="notif-prefs">
      <DialogTitle id="notif-prefs">{t('title')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t('description')}
        </Typography>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={2} sx={{ justifyContent: 'flex-end' }}>
            <Typography variant="caption" sx={{ width: 88, textAlign: 'center' }}>
              {t('inApp')}
            </Typography>
            <Typography variant="caption" sx={{ width: 88, textAlign: 'center' }}>
              {t('email')}
            </Typography>
          </Stack>
          {preferences.map((preference) => {
            const label = t(`kinds.${preference.kind}`)
            return (
              <Stack
                key={preference.kind}
                direction="row"
                spacing={2}
                sx={{ alignItems: 'center', justifyContent: 'space-between' }}
              >
                <Typography variant="body2" sx={{ flex: 1 }}>
                  {label}
                </Typography>
                <Switch
                  checked={preference.inApp}
                  onChange={() => toggle(preference, 'inApp')}
                  slotProps={{ input: { 'aria-label': `${label}: ${t('inApp')}` } }}
                  sx={{ width: 88 }}
                />
                <Switch
                  checked={preference.email}
                  onChange={() => toggle(preference, 'email')}
                  slotProps={{ input: { 'aria-label': `${label}: ${t('email')}` } }}
                  sx={{ width: 88 }}
                />
              </Stack>
            )
          })}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('close')}</Button>
      </DialogActions>
    </Dialog>
  )
}

export function renderNotificationPreferencesDialog(props: { open: boolean; onClose: () => void }) {
  return <NotificationPreferencesDialog {...props} />
}
