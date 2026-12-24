'use client'

import { styles } from '@shared/styles/profile-modal.styles'

import { Avatar, Box, Button, Divider, IconButton, Popover, Stack, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { componentText } from '@shared/theme/tokens'
import type { ProfileModalProps } from '@shared/types/profile-modal'
import { getInitials } from '@shared/utils/get-initials'
import { LanguageSelector } from './LanguageSelector'

/**
 * Profile menu anchored to the header button. MUI Popover provides the focus trap, Escape and
 * outside-click closing, and returns focus to the button that opened it.
 */
export function ProfileModal({
  open,
  anchorRef,
  userProfile,
  actions,
  persistLocale = false,
  onClose,
}: ProfileModalProps) {
  const t = useTranslations('marketplace.profile')

  return (
    <Popover
      open={open}
      anchorEl={open ? () => anchorRef.current : null}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-modal': true,
          'aria-label': t('dialogLabel'),
          sx: styles.panel,
        },
      }}
    >
      <Stack
        direction="row"
        alignItems="flex-start"
        justifyContent="space-between"
        sx={styles.header}
      >
        <Stack direction="row" spacing={1.5} alignItems="center" sx={styles.identity}>
          <Avatar alt={userProfile.name} src={userProfile.avatar} sx={styles.avatar}>
            {!userProfile.avatar ? getInitials(userProfile.name) : null}
          </Avatar>
          <Box sx={styles.identityText}>
            <Typography noWrap sx={componentText.modalTitle}>
              {userProfile.name}
            </Typography>
            <Typography noWrap sx={styles.role}>
              {userProfile.role ? t(`roles.${userProfile.role}`) : null}
            </Typography>
          </Box>
        </Stack>
        <IconButton aria-label={t('closeProfile')} size="small" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {userProfile.company || userProfile.email ? (
        <Box sx={styles.accountCard}>
          {userProfile.company ? (
            <Typography sx={styles.company}>{userProfile.company}</Typography>
          ) : null}
          <Typography sx={styles.email}>{userProfile.email}</Typography>
        </Box>
      ) : null}

      <Divider sx={styles.divider} />

      <Stack spacing={1}>
        <LanguageSelector persistLocale={persistLocale} />

        {actions.map((action) => {
          const Icon = action.icon
          const isDanger = action.tone === 'danger'
          const linkProps = action.href
            ? { component: Link, href: action.href }
            : { component: 'button' as const, type: 'button' as const }
          return (
            <Button
              key={action.label}
              {...linkProps}
              onClick={() => {
                action.onClick?.()
                onClose()
              }}
              startIcon={<Icon />}
              fullWidth
              sx={styles.action(isDanger)}
            >
              <Typography component="span" sx={styles.actionLabel}>
                {action.label}
              </Typography>
            </Button>
          )
        })}
      </Stack>
    </Popover>
  )
}
