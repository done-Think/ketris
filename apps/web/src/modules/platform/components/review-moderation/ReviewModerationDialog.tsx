'use client'

import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from '@mui/material'
import { useTranslations } from 'next-intl'

import { extractErrorMessage } from '@shared/utils/error-message'

import { useReviewModerationDetail } from '../../hooks/use-review-moderation'
import { styles } from '../../styles/review-moderation.styles'
import type { ReviewModerationDialogProps } from '../../types/review-moderation'
import { ReviewModerationDecisionForm } from './ReviewModerationDecisionForm'

export function ReviewModerationDialog({
  reviewId,
  onDecided,
  onClose,
}: ReviewModerationDialogProps) {
  const t = useTranslations('platform.reviewModeration.dialog')
  const query = useReviewModerationDetail(reviewId)

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="review-moderation-dialog-title"
    >
      {query.data ? (
        <ReviewModerationDecisionForm
          key={query.data.reviewId}
          detail={query.data}
          onDecided={onDecided}
          onClose={onClose}
        />
      ) : (
        <>
          <DialogTitle id="review-moderation-dialog-title">{t('title')}</DialogTitle>
          <DialogContent>
            {query.isError ? (
              <Alert severity="error">
                {extractErrorMessage(query.error, t('errors.load'), {
                  REVIEW_NOT_FOUND: t('errors.notFound'),
                })}
              </Alert>
            ) : (
              <Box sx={styles.loading}>
                <CircularProgress size={28} aria-label={t('loading')} />
              </Box>
            )}
          </DialogContent>
          <DialogActions sx={styles.actions}>
            <Button onClick={onClose}>{t('close')}</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  )
}
