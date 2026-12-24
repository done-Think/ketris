'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import GavelRoundedIcon from '@mui/icons-material/GavelRounded'
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded'
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Typography,
} from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { RhfOptionCards, RhfTextField } from '@shared/components/form'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import {
  REVIEW_MODERATION_NOTE_MAX_LENGTH,
  REVIEW_MODERATION_REASONS,
  moderationReasonsFor,
} from '@shared/contracts/reviews/review-moderation'
import { extractErrorMessage } from '@shared/utils/error-message'

import { useDecideReviewModeration } from '../../hooks/use-review-moderation'
import { useReviewModerationSubjects } from '../../hooks/use-review-moderation-subjects'
import { buildReviewModerationDecisionSchema } from '../../schemas/review-moderation-decision-schema'
import { styles } from '../../styles/review-moderation.styles'
import type {
  ReviewModerationChoice,
  ReviewModerationDecisionFormInput,
  ReviewModerationDecisionFormProps,
  ReviewModerationDecisionFormValues,
} from '../../types/review-moderation'
import {
  defaultModerationReason,
  reviewModerationChoices,
  reviewModerationMembers,
} from '../../utils/review-moderation'
import { ReviewModerationDetailSummary } from './ReviewModerationDetailSummary'

export function ReviewModerationDecisionForm({
  detail,
  onDecided,
  onClose,
}: ReviewModerationDecisionFormProps) {
  const t = useTranslations('platform.reviewModeration')
  const formatter = useFormatter()
  const { enqueueSnackbar } = useSnackbar()
  const mutation = useDecideReviewModeration()
  const { subjectLabel, subjectsLabel } = useReviewModerationSubjects()
  const choices = useMemo(() => reviewModerationChoices(detail), [detail])
  const schema = useMemo(
    () =>
      buildReviewModerationDecisionSchema(
        (key) => t(`dialog.errors.${key}`, { maximum: REVIEW_MODERATION_NOTE_MAX_LENGTH }),
        choices,
      ),
    [t, choices],
  )
  const { control, handleSubmit, setValue } = useForm<ReviewModerationDecisionFormInput>({
    defaultValues: { choice: null, reason: null, note: '' },
    resolver: zodResolver(schema, undefined, { raw: true }),
  })
  const [choice, note] = useWatch({ control, name: ['choice', 'note'] })
  const chosen = choices.find((item) => item.key === choice)
  const reasons = chosen ? moderationReasonsFor(chosen.action) : REVIEW_MODERATION_REASONS
  const reviewer = t(`reviewerTypes.${detail.reviewerType ?? 'CLIENT'}`)
  const subtitle = [
    subjectsLabel(reviewModerationMembers(detail), detail.tenantName),
    detail.authorName
      ? t('dialog.reviewerWithName', { reviewer, name: detail.authorName })
      : reviewer,
    ...(detail.score !== null ? [t('dialog.stars', { count: detail.score })] : []),
    formatter.dateTime(new Date(detail.createdAt), 'short'),
  ].join(' · ')
  const choiceLabel = (item: ReviewModerationChoice) =>
    item.subject && (item.action === 'APPROVE_REPLY' || item.action === 'REMOVE_REPLY')
      ? t(`replyActionFor.${item.action}`, { subject: subjectLabel(item.subject) })
      : t(`actions.${item.action}.label`)
  const errorMessage = mutation.error
    ? extractErrorMessage(mutation.error, t('dialog.errors.generic'), {
        REVIEW_MODERATION_CONFLICT: t('dialog.errors.conflict'),
        REVIEW_NOTHING_TO_MODERATE: t('dialog.errors.nothingToModerate'),
        REVIEW_NOT_FOUND: t('dialog.errors.notFound'),
        FORBIDDEN: t('dialog.errors.forbidden'),
      })
    : null

  function submit(values: ReviewModerationDecisionFormValues) {
    mutation.mutate(values, {
      onSuccess: () => {
        enqueueSnackbar(t('dialog.success'), { variant: 'success' })
        onDecided()
        onClose()
      },
    })
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={handleSubmit((values) => submit(schema.parse(values)))}
    >
      <DialogTitle component="div" id="review-moderation-dialog-header">
        <Typography
          id="review-moderation-dialog-title"
          component="h2"
          variant="h6"
          sx={styles.dialogTitle}
        >
          <GavelRoundedIcon sx={styles.dialogTitleIcon} aria-hidden />
          {t('dialog.title')}
        </Typography>
        <Typography sx={styles.dialogSubtitle}>{subtitle}</Typography>
      </DialogTitle>
      <DialogContent sx={styles.dialogContent}>
        <ReviewModerationDetailSummary detail={detail} />
        {choices.length > 0 ? (
          <>
            <RhfOptionCards
              control={control}
              name="choice"
              label={t('dialog.actionLabel')}
              required
              disabled={mutation.isPending}
              options={choices.map((item) => ({
                value: item.key,
                label: choiceLabel(item),
                hint: t(`actions.${item.action}.hint`),
              }))}
              onValueChange={(value) => {
                const next = choices.find((item) => item.key === value)
                if (next) setValue('reason', defaultModerationReason(next.action))
              }}
            />
            <RhfTextField
              control={control}
              name="reason"
              select
              required
              label={t('dialog.reasonLabel')}
              disabled={mutation.isPending || !chosen}
              fullWidth
            >
              {reasons.map((reason) => (
                <MenuItem key={reason} value={reason}>
                  {t(`moderationReasons.${reason}`)}
                </MenuItem>
              ))}
            </RhfTextField>
            <RhfTextField
              control={control}
              name="note"
              label={
                <>
                  {t('dialog.noteLabel')}{' '}
                  <Box component="span" sx={styles.optional}>
                    {t('dialog.noteHint')}
                  </Box>
                </>
              }
              multiline
              minRows={2}
              fullWidth
              disabled={mutation.isPending}
            />
            <Typography sx={styles.counter}>
              {t('dialog.counter', {
                count: reviewCommentLength(note),
                maximum: REVIEW_MODERATION_NOTE_MAX_LENGTH,
              })}
            </Typography>
            <Typography sx={styles.note}>
              <NotificationsNoneRoundedIcon sx={styles.noteIcon} aria-hidden />
              {t('dialog.notice')}
            </Typography>
          </>
        ) : (
          <Alert severity="info">{t('dialog.nothingToDecide')}</Alert>
        )}
        {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
      </DialogContent>
      <DialogActions sx={styles.actions}>
        <Button disabled={mutation.isPending} onClick={onClose}>
          {t(choices.length > 0 ? 'dialog.cancel' : 'dialog.close')}
        </Button>
        {choices.length > 0 ? (
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {t('dialog.submit')}
          </Button>
        ) : null}
      </DialogActions>
    </Box>
  )
}
