'use client'

import { styles } from '../styles/agenda-visit-review-invitation-card.styles'

import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import StarRateRoundedIcon from '@mui/icons-material/StarRateRounded'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import { Box, Button, Skeleton, Typography } from '@mui/material'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'

import { getPathname } from '@/i18n/navigation'
import { lastInstantBefore } from '@shared/contracts/time/time-zone-calendar'

import { useAgendaVisitReviewInvitation } from '../hooks/use-agenda-visit-review-invitation'
import type { AgendaVisitReviewInvitationCardProps } from '../types/agenda-event'
import { visitReviewWhatsAppUrl } from '../utils/visit-review-invitation-links'

export function AgendaVisitReviewInvitationCard({ event }: AgendaVisitReviewInvitationCardProps) {
  const t = useTranslations('agenda.eventDetail.reviewInvitation')
  const formatter = useFormatter()
  const locale = useLocale()
  const { enqueueSnackbar } = useSnackbar()
  const invitationQuery = useAgendaVisitReviewInvitation(event.id, true)
  const invitation = invitationQuery.data

  if (invitationQuery.isPending) return <Skeleton variant="rounded" height={96} />
  if (invitationQuery.isError) return null
  if (!invitation && event.status !== 'COMPLETED') return null

  const link = invitation
    ? new URL(
        getPathname({
          locale,
          href: { pathname: '/visit-review/[token]', params: { token: invitation.token } },
        }),
        window.location.origin,
      ).href
    : null
  const whatsAppUrl =
    invitation && link
      ? visitReviewWhatsAppUrl(
          invitation.phone,
          t('whatsAppMessage', { name: event.participant, link }),
        )
      : null
  const validUntil = invitation
    ? formatter.dateTime(lastInstantBefore(new Date(invitation.expiresAt)), {
        day: 'numeric',
        month: 'long',
      })
    : ''

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      enqueueSnackbar(t('copied'), { variant: 'success' })
    } catch {
      enqueueSnackbar(t('copyError'), { variant: 'error' })
    }
  }

  return (
    <Box component="section" aria-labelledby="visit-review-invitation-title" sx={styles.card}>
      <Box sx={styles.header}>
        <StarRateRoundedIcon sx={styles.icon} />
        <Typography id="visit-review-invitation-title" component="h3" sx={styles.title}>
          {t('title')}
        </Typography>
        {invitation ? (
          <Typography component="span" sx={styles.state(invitation.state)}>
            {t(`states.${invitation.state}`)}
          </Typography>
        ) : null}
      </Box>

      <Typography sx={styles.text}>
        {!invitation
          ? t('notIssued')
          : invitation.state === 'REVIEWED'
            ? t('reviewed')
            : invitation.state === 'CLOSED'
              ? t('closed')
              : invitation.maskedEmail
                ? t('sentByEmail', { email: invitation.maskedEmail, date: validUntil })
                : t('withoutEmail', { date: validUntil })}
      </Typography>

      {invitation?.state === 'OPEN' ? (
        <Box sx={styles.actions}>
          <Button
            type="button"
            variant="outlined"
            startIcon={<ContentCopyRoundedIcon sx={styles.actionIcon} />}
            onClick={copy}
          >
            {t('copyLink')}
          </Button>
          {whatsAppUrl ? (
            <Button
              variant="contained"
              color="success"
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={<WhatsAppIcon sx={styles.actionIcon} />}
            >
              {t('sendWhatsApp')}
            </Button>
          ) : null}
        </Box>
      ) : null}
    </Box>
  )
}
