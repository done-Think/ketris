'use client'

import { Box, Chip, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'

import { getReviewChipStyles } from '@shared/styles/review-chip.styles'

import { useReviewModerationSubjects } from '../../hooks/use-review-moderation-subjects'
import { styles } from '../../styles/review-moderation.styles'
import type { ReviewModerationMemberProps } from '../../types/review-moderation'
import { reviewModerationStatusTones } from '../../utils/review-moderation'

export function ReviewModerationMember({ member }: ReviewModerationMemberProps) {
  const t = useTranslations('platform.reviewModeration')
  const formatter = useFormatter()
  const { subjectLabel } = useReviewModerationSubjects()
  const list = (items: readonly string[]) => formatter.list(items, { type: 'conjunction' })
  const date = (value: string) => formatter.dateTime(new Date(value), 'short')
  const facts = [
    member.dispute
      ? {
          key: 'dispute',
          label: t('detail.disputeLabel'),
          text: t('detail.dispute', {
            reason: t(`reportReasons.${member.dispute.reason}`),
            details: member.dispute.details,
          }),
        }
      : null,
    member.reply
      ? {
          key: 'reply',
          label: t('detail.replyLabel', {
            status: t(`detail.replyStatuses.${member.reply.moderationStatus}`),
          }),
          text: [
            t('detail.quote', { text: member.reply.body }),
            ...(member.reply.contentFlags.length > 0
              ? [
                  t('detail.replyFlags', {
                    flags: list(member.reply.contentFlags.map((flag) => t(`flags.${flag}`))),
                  }),
                ]
              : []),
          ].join(' · '),
        }
      : null,
    member.reports.length > 0
      ? {
          key: 'reports',
          label: t('detail.reportsLabel', { pending: member.pendingReports }),
          text: [
            list(
              member.reports.map((report) =>
                t('detail.reportCount', {
                  reason: t(`reportReasons.${report.reason}`),
                  count: report.count,
                }),
              ),
            ),
            ...member.reports
              .flatMap((report) => report.details)
              .map((text) => t('detail.quote', { text })),
          ].join(' · '),
        }
      : null,
  ].filter((fact) => fact !== null)
  const decisions = member.decisions.filter((decision) => decision !== null)

  return (
    <Box component="section" aria-label={subjectLabel(member)} sx={styles.member}>
      <Box sx={styles.memberHeader}>
        <Typography component="h3" sx={styles.memberTitle}>
          {subjectLabel(member)}
        </Typography>
        <Chip
          size="small"
          label={t(`statuses.${member.moderationStatus}`)}
          sx={getReviewChipStyles(reviewModerationStatusTones[member.moderationStatus])}
        />
      </Box>
      {facts.length > 0 ? (
        <Box component="ul" sx={styles.facts}>
          {facts.map((fact) => (
            <Typography component="li" key={fact.key} sx={styles.fact}>
              <Box component="span" sx={styles.factLabel}>
                {fact.label}
              </Box>{' '}
              {fact.text}
            </Typography>
          ))}
        </Box>
      ) : (
        <Typography sx={styles.muted}>{t('detail.nothingElse')}</Typography>
      )}
      {decisions.length > 0 ? (
        <Box>
          <Typography sx={styles.factLabel}>{t('detail.historyLabel')}</Typography>
          <Box component="ul" sx={styles.history}>
            {decisions.map((decision) => (
              <Typography component="li" key={decision.id} sx={styles.fact}>
                {t('detail.historyItem', {
                  date: date(decision.createdAt),
                  moderator: decision.moderatorName,
                  action: t(`actions.${decision.action}.label`),
                  reason: t(`moderationReasons.${decision.reason}`),
                })}
                {decision.note ? ` · ${t('detail.historyNote', { note: decision.note })}` : null}
              </Typography>
            ))}
          </Box>
        </Box>
      ) : null}
    </Box>
  )
}
