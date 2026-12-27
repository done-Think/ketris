'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { RhfOptionCards, RhfTextField } from '@shared/components/form'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import {
  REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
  REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
  REVIEW_REPORT_REASONS,
} from '@shared/contracts/reviews/review-moderation'
import { extractErrorMessage } from '@shared/utils/error-message'
import { formatReviewAge } from '@shared/utils/review-list'

import { useDisputeReview } from '../../hooks/use-received-reviews'
import { buildReviewDisputeSchema } from '../../schemas/review-dispute-schema'
import { styles } from '../../styles/review-dialog.styles'
import type {
  ReviewDisputeDialogProps,
  ReviewDisputeFormInput,
  ReviewDisputeFormValues,
} from '../../types/received-reviews'

export function ReviewDisputeDialog({ review, onClose }: ReviewDisputeDialogProps) {
  const t = useTranslations('marketplace.receivedReviews.disputeDialog')
  const reviewT = useTranslations('marketplace.receivedReviews')
  const formatter = useFormatter()
  const { enqueueSnackbar } = useSnackbar()
  const mutation = useDisputeReview()
  const schema = useMemo(
    () =>
      buildReviewDisputeSchema((key) =>
        t(`errors.${key}`, {
          minimum: REVIEW_DISPUTE_DETAILS_MIN_LENGTH,
          maximum: REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
        }),
      ),
    [t],
  )
  const { control, handleSubmit } = useForm<ReviewDisputeFormInput>({
    defaultValues: { reason: null, details: '' },
    resolver: zodResolver(schema, undefined, { raw: true }),
  })
  const details = useWatch({ control, name: 'details' })
  const options = REVIEW_REPORT_REASONS.map((reason) => ({
    value: reason,
    label: t(`reasons.${reason}.label`),
    hint: t(`reasons.${reason}.hint`),
  }))
  const errorMessage = mutation.error
    ? extractErrorMessage(mutation.error, t('errors.generic'), {
        REVIEW_DISPUTE_EXISTS: t('errors.exists'),
        REVIEW_NOT_FOUND: t('errors.notFound'),
        FORBIDDEN: t('errors.forbidden'),
      })
    : null

  function submit(values: ReviewDisputeFormValues) {
    mutation.mutate(
      { reviewId: review.id, payload: values },
      {
        onSuccess: () => {
          enqueueSnackbar(t('success'), { variant: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <Dialog
      open
      onClose={() => !mutation.isPending && onClose()}
      fullWidth
      maxWidth="sm"
      aria-labelledby="review-dispute-dialog-title"
    >
      <Box
        component="form"
        noValidate
        onSubmit={handleSubmit((values) => submit(schema.parse(values)))}
      >
        <DialogTitle component="div" id="review-dispute-dialog-header">
          <Typography id="review-dispute-dialog-title" component="h2" variant="h6">
            {t('title')}
          </Typography>
          <Typography sx={styles.subtitle}>
            {t('subtitle', {
              reviewer: reviewT(`reviewerTypes.${review.reviewerType ?? 'CLIENT'}`),
              score: review.score ?? 0,
              age: formatReviewAge(formatter, review.createdAt),
            })}
          </Typography>
        </DialogTitle>
        <DialogContent sx={styles.content}>
          {review.comment ? (
            <Typography sx={styles.quote}>{t('quote', { comment: review.comment })}</Typography>
          ) : null}
          <RhfOptionCards
            control={control}
            name="reason"
            label={t('reasonLabel')}
            options={options}
            required
            disabled={mutation.isPending}
          />
          <RhfTextField
            control={control}
            name="details"
            label={t('detailsLabel')}
            required
            multiline
            minRows={2}
            fullWidth
            disabled={mutation.isPending}
          />
          <Typography sx={styles.counter}>
            {t('counter', {
              count: reviewCommentLength(details),
              maximum: REVIEW_DISPUTE_DETAILS_MAX_LENGTH,
            })}
          </Typography>
          <Typography sx={styles.note}>
            <InfoOutlinedIcon sx={styles.noteIcon} aria-hidden />
            {t('note')}
          </Typography>
          {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}
        </DialogContent>
        <DialogActions sx={styles.actions}>
          <Button disabled={mutation.isPending} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {t('submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
