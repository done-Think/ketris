'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Box, Button, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { RhfTextField } from '@shared/components/form'
import { ReviewContentFlagsAlert } from '@shared/components/reviews'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import { REVIEW_REPLY_MAX_LENGTH } from '@shared/contracts/reviews/review-moderation'
import { lastInstantBefore } from '@shared/contracts/time/time-zone-calendar'
import { extractErrorMessage } from '@shared/utils/error-message'

import { useReplyToReview } from '../../hooks/use-received-reviews'
import { buildReviewReplySchema } from '../../schemas/review-reply-schema'
import { styles } from '../../styles/received-reviews.styles'
import type {
  ReviewReplyFormInput,
  ReviewReplyFormProps,
  ReviewReplyFormValues,
} from '../../types/received-reviews'

export function ReviewReplyForm({ review, onSaved, onDone }: ReviewReplyFormProps) {
  const t = useTranslations('marketplace.receivedReviews.replyForm')
  const formatter = useFormatter()
  const { enqueueSnackbar } = useSnackbar()
  const mutation = useReplyToReview()
  const mode = review.reply ? 'update' : 'create'
  const schema = useMemo(
    () => buildReviewReplySchema((key) => t(`errors.${key}`, { maximum: REVIEW_REPLY_MAX_LENGTH })),
    [t],
  )
  const { control, handleSubmit } = useForm<ReviewReplyFormInput>({
    defaultValues: { body: review.reply?.body ?? '' },
    resolver: zodResolver(schema, undefined, { raw: true }),
  })
  const body = useWatch({ control, name: 'body' })
  const errorMessage = mutation.error
    ? extractErrorMessage(mutation.error, t('errors.generic'), {
        REVIEW_NOT_FOUND: t('errors.notFound'),
        REVIEW_REPLY_EXISTS: t('errors.exists'),
        REVIEW_REPLY_NOT_FOUND: t('errors.notFound'),
        REVIEW_REPLY_NOT_ALLOWED: t('errors.notAllowed'),
        REVIEW_REPLY_EDIT_WINDOW_CLOSED: t('errors.editClosed'),
        REVIEW_LOCKED_BY_MODERATION: t('errors.locked'),
        FORBIDDEN: t('errors.forbidden'),
      })
    : null
  const hint = review.reply
    ? t('editUntil', {
        date: formatter.dateTime(lastInstantBefore(new Date(review.reply.editableUntil)), {
          day: 'numeric',
          month: 'long',
        }),
      })
    : t('createHint')

  function submit(values: ReviewReplyFormValues) {
    mutation.mutate(
      { reviewId: review.id, mode, payload: values },
      {
        onSuccess: (reply) => {
          enqueueSnackbar(
            reply?.moderationStatus === 'PENDING' ? t('pending') : t(`success.${mode}`),
            { variant: 'success' },
          )
          onSaved()
          onDone()
        },
      },
    )
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={handleSubmit((values) => submit(schema.parse(values)))}
      sx={styles.form}
    >
      <RhfTextField
        control={control}
        name="body"
        label={t('label')}
        multiline
        minRows={2}
        fullWidth
        autoFocus
        disabled={mutation.isPending}
      />
      <ReviewContentFlagsAlert text={body} subject="reply" />
      {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
      <Box sx={styles.formFooter}>
        <Typography sx={styles.formHint}>
          {t('counter', { count: reviewCommentLength(body), maximum: REVIEW_REPLY_MAX_LENGTH })}
          {' · '}
          {hint}
        </Typography>
        <Box sx={styles.formActions}>
          <Button disabled={mutation.isPending} onClick={onDone}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {t(`submit.${mode}`)}
          </Button>
        </Box>
      </Box>
    </Box>
  )
}
