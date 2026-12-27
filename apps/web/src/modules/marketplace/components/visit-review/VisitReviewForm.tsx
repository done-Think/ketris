'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'

import { RhfTextField } from '@shared/components/form'
import {
  ReviewContentFlagsAlert,
  ReviewPendingModerationAlert,
  ReviewRulesNote,
} from '@shared/components/reviews'

import { buildVisitReviewSchema } from '../../schemas/visit-review-schema'
import { styles } from '../../styles/visit-review.styles'
import type { VisitReviewFormInput, VisitReviewFormProps } from '../../types/visit-review'
import { firstReviewScore } from '../../utils/visit-review'
import { VisitReviewScoreField } from './VisitReviewScoreField'

export function VisitReviewForm({
  review,
  initialScore,
  mode,
  isPending,
  errorMessage,
  onSubmit,
  onCancel,
}: VisitReviewFormProps) {
  const t = useTranslations('marketplace.visitReview')
  const schema = useMemo(() => buildVisitReviewSchema((key) => t(`errors.${key}`)), [t])
  const form = useForm<VisitReviewFormInput>({
    defaultValues: {
      broker: firstReviewScore(review.broker.reviewScores) ?? initialScore,
      agency: firstReviewScore(review.agency.reviewScores),
      comment: review.comment ?? '',
    },
    resolver: zodResolver(schema),
  })
  const pending = isPending || form.formState.isSubmitting
  const comment = useWatch({ control: form.control, name: 'comment' })
  const commentPublic = mode === 'create' || review.commentPublic

  return (
    <FormProvider {...form}>
      <Box
        component="form"
        noValidate
        onSubmit={form.handleSubmit((values) => onSubmit(schema.parse(values)))}
        sx={styles.form}
      >
        <VisitReviewScoreField
          name="broker"
          role={t('brokerRole')}
          personName={review.broker.name}
          disabled={pending}
        />
        <VisitReviewScoreField
          name="agency"
          role={t('agencyRole')}
          personName={review.agency.name}
          disabled={pending}
        />
        <Box sx={[styles.card, styles.commentCard]}>
          <RhfTextField
            control={form.control}
            name="comment"
            label={t('comment')}
            helperText={t(commentPublic ? 'commentHelperPublic' : 'commentHelper')}
            multiline
            minRows={3}
            fullWidth
            disabled={pending}
          />
          <ReviewContentFlagsAlert text={comment} subject="comment" />
          <ReviewRulesNote />
        </Box>
        {review.moderationStatus === 'PENDING' ? <ReviewPendingModerationAlert /> : null}

        {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}

        <Button type="submit" variant="contained" disabled={pending} sx={styles.submit}>
          {pending ? (
            <CircularProgress size={22} />
          ) : mode === 'create' ? (
            t('submit')
          ) : (
            t('saveChanges')
          )}
        </Button>
        {onCancel ? (
          <Button type="button" onClick={onCancel} disabled={pending} sx={styles.secondary}>
            {t('cancelEdit')}
          </Button>
        ) : null}
        <Typography sx={styles.privacy}>{t('privacy')}</Typography>
      </Box>
    </FormProvider>
  )
}
