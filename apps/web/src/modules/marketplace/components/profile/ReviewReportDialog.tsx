'use client'

import { zodResolver } from '@hookform/resolvers/zod'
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
import { useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { RhfOptionCards, RhfTextField } from '@shared/components/form'
import { reviewCommentLength } from '@shared/contracts/reviews/review-limits'
import {
  REVIEW_REPORT_DETAILS_MAX_LENGTH,
  REVIEW_REPORT_REASONS,
} from '@shared/contracts/reviews/review-moderation'
import { extractErrorMessage } from '@shared/utils/error-message'

import { useReportReviewComment } from '../../hooks/use-public-review-comments'
import { buildReviewReportSchema } from '../../schemas/review-report-schema'
import { styles } from '../../styles/review-dialog.styles'
import type {
  ReviewReportDialogProps,
  ReviewReportFormInput,
  ReviewReportFormValues,
} from '../../types/review-comments'

export function ReviewReportDialog({ reviewId, onClose }: ReviewReportDialogProps) {
  const t = useTranslations('marketplace.publicProfile.comments.reportDialog')
  const { enqueueSnackbar } = useSnackbar()
  const mutation = useReportReviewComment()
  const schema = useMemo(
    () =>
      buildReviewReportSchema((key) =>
        t(`errors.${key}`, { maximum: REVIEW_REPORT_DETAILS_MAX_LENGTH }),
      ),
    [t],
  )
  const { control, handleSubmit } = useForm<ReviewReportFormInput>({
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
        REVIEW_NOT_FOUND: t('errors.notFound'),
        REVIEW_REPORT_RATE_LIMITED: t('errors.rateLimited'),
      })
    : null

  function submit(values: ReviewReportFormValues) {
    mutation.mutate(
      { reviewId, payload: values },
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
      aria-labelledby="review-report-dialog-title"
    >
      <Box
        component="form"
        noValidate
        onSubmit={handleSubmit((values) => submit(schema.parse(values)))}
      >
        <DialogTitle component="div" id="review-report-dialog-header">
          <Typography id="review-report-dialog-title" component="h2" variant="h6">
            {t('title')}
          </Typography>
          <Typography sx={styles.subtitle}>{t('subtitle')}</Typography>
        </DialogTitle>
        <DialogContent sx={styles.content}>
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
            label={
              <>
                {t('detailsLabel')}{' '}
                <Box component="span" sx={styles.optional}>
                  {t('optional')}
                </Box>
              </>
            }
            multiline
            minRows={2}
            fullWidth
            disabled={mutation.isPending}
          />
          <Typography sx={styles.counter}>
            {t('counter', {
              count: reviewCommentLength(details),
              maximum: REVIEW_REPORT_DETAILS_MAX_LENGTH,
            })}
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
