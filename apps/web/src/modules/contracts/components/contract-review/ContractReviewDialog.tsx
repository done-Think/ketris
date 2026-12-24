'use client'

import * as reviewStyles from '../../styles/contract-review.styles'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormHelperText,
  Rating,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import {
  ReviewContentFlagsAlert,
  ReviewPendingModerationAlert,
  ReviewRulesNote,
} from '@shared/components/reviews'
import {
  REVIEW_COMMENT_MAX_LENGTH,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'

import {
  contractReviewCriterionIcons,
  contractReviewScoreLabelKeys,
} from '../../config/contract-review-criteria'
import { useSaveContractReview } from '../../hooks/use-contract-review'
import { createContractReviewSchema } from '../../schemas/contract-review-schema'
import type {
  ContractReviewDialogProps,
  ContractReviewFormValues,
} from '../../types/contract-review'
import { contractError } from '../../utils/contract-error'
import {
  buildContractReviewPayload,
  contractReviewDefaultValues,
  lastReviewDay,
} from '../../utils/contract-review'
import { formatContractCode } from '../../utils/format-contract-code'

export function ContractReviewDialog({
  target,
  status,
  initialScore,
  onClose,
}: ContractReviewDialogProps) {
  const t = useTranslations('contracts.review')
  const errors = useTranslations('contracts.errors')
  const formatter = useFormatter()
  const { enqueueSnackbar } = useSnackbar()
  const mutation = useSaveContractReview(target.contractId)
  const mode = status.review ? 'update' : 'create'
  const criteria = useMemo(
    () => [...status.criteria, ...status.optionalCriteria],
    [status.criteria, status.optionalCriteria],
  )
  const schema = useMemo(
    () =>
      createContractReviewSchema(status.criteria, status.optionalCriteria, (key) =>
        t(`validation.${key}`, { maximum: REVIEW_COMMENT_MAX_LENGTH }),
      ),
    [status.criteria, status.optionalCriteria, t],
  )
  const { control, handleSubmit } = useForm<ContractReviewFormValues>({
    defaultValues: contractReviewDefaultValues(status, initialScore),
    resolver: zodResolver(schema),
  })
  const comment = useWatch({ control, name: 'comment' })
  const deadline = status.review?.editableUntil ?? status.reviewableUntil
  const commentPublic = status.review?.commentPublic ?? true

  async function submit(values: ContractReviewFormValues) {
    try {
      await mutation.mutateAsync({ mode, payload: buildContractReviewPayload(criteria, values) })
      enqueueSnackbar(t(mode === 'create' ? 'created' : 'updated'), { variant: 'success' })
      onClose()
    } catch (error) {
      enqueueSnackbar(contractError(error, errors), { variant: 'error' })
    }
  }

  return (
    <Dialog
      open
      onClose={() => !mutation.isPending && onClose()}
      fullWidth
      maxWidth="sm"
      aria-labelledby="contract-review-dialog-title"
    >
      <form noValidate onSubmit={handleSubmit(submit)}>
        <DialogTitle component="div">
          <Typography id="contract-review-dialog-title" component="h2" variant="h6">
            {t('dialog.title', { agency: target.agencyName })}
          </Typography>
          <Typography sx={reviewStyles.dialogSubtitleSx}>
            {t('dialog.subtitle', {
              code: formatContractCode(target.contractCode),
              moment: status.period?.moment ?? 'PERIODIC',
            })}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Stack sx={reviewStyles.dialogContentStackSx}>
            {status.criteria.map((criterion) => (
              <Controller
                key={criterion}
                control={control}
                name={`scores.${criterion}`}
                render={({ field, fieldState }) => (
                  <Box ref={field.ref} tabIndex={-1} sx={reviewStyles.requiredCriterionSx}>
                    <Typography
                      id={`contract-review-${criterion}`}
                      sx={reviewStyles.sectionLabelSx}
                    >
                      {t(`criteria.${criterion}.label`)}
                      <Box component="span" sx={reviewStyles.requiredMarkSx} aria-hidden>
                        *
                      </Box>
                    </Typography>
                    <Box sx={reviewStyles.headlineScoreSx}>
                      <Rating
                        name={`contract-review-${criterion}`}
                        value={field.value ?? null}
                        onChange={(_, value) => field.onChange(value)}
                        onBlur={field.onBlur}
                        size="large"
                        sx={reviewStyles.ratingSx}
                        getLabelText={(value) => t('starLabel', { count: value })}
                        aria-labelledby={`contract-review-${criterion}`}
                      />
                      <Typography sx={reviewStyles.scoreLabelSx} aria-live="polite">
                        {field.value ? t(contractReviewScoreLabelKeys[field.value - 1]) : ''}
                      </Typography>
                    </Box>
                    {fieldState.error && (
                      <FormHelperText error>{fieldState.error.message}</FormHelperText>
                    )}
                  </Box>
                )}
              />
            ))}
            {status.optionalCriteria.length > 0 && (
              <Typography sx={reviewStyles.sectionLabelSx}>
                {t('dialog.details')}{' '}
                <Box component="span" sx={reviewStyles.sectionHintSx}>
                  {t('dialog.detailsHint')}
                </Box>
              </Typography>
            )}
            {status.optionalCriteria.map((criterion) => (
              <Controller
                key={criterion}
                control={control}
                name={`scores.${criterion}`}
                render={({ field }) => {
                  const Icon = contractReviewCriterionIcons[criterion]
                  const score = field.value ?? null
                  return (
                    <Box sx={reviewStyles.criterionCardSx(score !== null)}>
                      <Box sx={reviewStyles.criterionIconSx}>
                        <Icon aria-hidden />
                      </Box>
                      <Box sx={reviewStyles.criterionTextSx}>
                        <Typography
                          id={`contract-review-${criterion}`}
                          sx={reviewStyles.criterionLabelSx}
                        >
                          {t(`criteria.${criterion}.label`)}
                        </Typography>
                        <Typography sx={reviewStyles.criterionHelpSx}>
                          {t(`criteria.${criterion}.help`)}
                        </Typography>
                      </Box>
                      <Box sx={reviewStyles.criterionScoreSx}>
                        <Rating
                          name={`contract-review-${criterion}`}
                          value={score}
                          onChange={(_, value) => field.onChange(value)}
                          onBlur={field.onBlur}
                          sx={reviewStyles.ratingSx}
                          getLabelText={(value) => t('starLabel', { count: value })}
                          aria-labelledby={`contract-review-${criterion}`}
                        />
                        {score === null ? (
                          <Typography sx={reviewStyles.skippedLabelSx}>{t('skipped')}</Typography>
                        ) : (
                          <Button size="small" onClick={() => field.onChange(null)}>
                            {t('skip')}
                          </Button>
                        )}
                      </Box>
                    </Box>
                  )
                }}
              />
            ))}
            <Controller
              control={control}
              name="comment"
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label={t('dialog.comment')}
                  placeholder={t('dialog.commentPlaceholder')}
                  multiline
                  minRows={3}
                  margin="normal"
                  error={Boolean(fieldState.error)}
                  helperText={
                    fieldState.error?.message ??
                    t(commentPublic ? 'dialog.commentHelperPublic' : 'dialog.commentHelperPrivate')
                  }
                />
              )}
            />
            <Typography sx={reviewStyles.commentCounterSx}>
              {t('dialog.commentCount', {
                count: reviewCommentLength(comment),
                maximum: REVIEW_COMMENT_MAX_LENGTH,
              })}
            </Typography>
            <ReviewContentFlagsAlert text={comment} subject="comment" />
            <ReviewRulesNote />
            {status.review?.moderationStatus === 'PENDING' ? (
              <ReviewPendingModerationAlert />
            ) : null}
            {deadline && (
              <Alert severity="info">
                {t(`dialog.${mode}Info`, {
                  date: formatter.dateTime(lastReviewDay(deadline), 'short'),
                })}
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={mutation.isPending} onClick={onClose}>
            {t('dialog.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {t(`dialog.${mode}Submit`)}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
