'use client'

import * as reviewStyles from '../../styles/maintenance-ticket-review.styles'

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
  REVIEW_COMMENT_MAX_LENGTH,
  reviewCommentLength,
} from '@shared/contracts/reviews/review-limits'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import {
  maintenanceReviewCriterionIcons,
  maintenanceReviewScoreLabelKeys,
} from '../../config/maintenance-review-criteria'
import { useMaintenanceErrorMessage } from '../../hooks/use-maintenance-error-message'
import { useSaveMaintenanceTicketReview } from '../../hooks/use-maintenance-review'
import { createMaintenanceReviewSchema } from '../../schemas/maintenance-review-schema'
import type {
  MaintenanceTicketReviewDialogProps,
  MaintenanceTicketReviewFormValues,
} from '../../types/maintenance-review'
import {
  buildMaintenanceReviewPayload,
  lastDayBefore,
  maintenanceReviewDefaultValues,
} from '../../utils/maintenance-review'
import { MaintenanceProviderAvatar } from '../MaintenanceProviderAvatar'

export function MaintenanceTicketReviewDialog({
  ticket,
  status,
  initialScore,
  onClose,
}: MaintenanceTicketReviewDialogProps) {
  const t = useTranslations('dashboard.maintenance.review')
  const formatter = useFormatter()
  const errorMessage = useMaintenanceErrorMessage()
  const { enqueueSnackbar } = useSnackbar()
  const mutation = useSaveMaintenanceTicketReview(ticket.id)
  const mode = status.review ? 'update' : 'create'
  const schema = useMemo(
    () =>
      createMaintenanceReviewSchema(status.criteria, (key) =>
        t(`validation.${key}`, { maximum: REVIEW_COMMENT_MAX_LENGTH }),
      ),
    [status.criteria, t],
  )
  const { control, handleSubmit } = useForm<MaintenanceTicketReviewFormValues>({
    defaultValues: maintenanceReviewDefaultValues(status.criteria, status.review, initialScore),
    resolver: zodResolver(schema),
  })
  const comment = useWatch({ control, name: 'comment' })
  const deadline = status.review?.editableUntil ?? status.reviewableUntil
  const provider = ticket.provider?.name ?? t('providerFallback')

  async function submit(values: MaintenanceTicketReviewFormValues) {
    try {
      await mutation.mutateAsync({
        mode,
        payload: buildMaintenanceReviewPayload(status.criteria, values),
      })
      enqueueSnackbar(t(mode === 'create' ? 'created' : 'updated'), { variant: 'success' })
      onClose()
    } catch (error) {
      enqueueSnackbar(errorMessage(error, t('saveError')), { variant: 'error' })
    }
  }

  return (
    <Dialog
      open
      onClose={() => !mutation.isPending && onClose()}
      fullWidth
      maxWidth="sm"
      aria-labelledby="maintenance-review-dialog-title"
    >
      <form noValidate onSubmit={handleSubmit(submit)}>
        <DialogTitle component="div" sx={reviewStyles.dialogHeaderSx}>
          <MaintenanceProviderAvatar name={provider} rating={null} />
          <Box sx={reviewStyles.cardTextSx}>
            <Typography id="maintenance-review-dialog-title" component="h2" variant="h6">
              {t('dialog.title', { provider })}
            </Typography>
            <Typography sx={reviewStyles.dialogSubtitleSx}>
              {t('dialog.subtitle', { ticket: ticket.title })}
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent>
          <Stack sx={reviewStyles.dialogContentStackSx}>
            {status.criteria.map((criterion) => (
              <Controller
                key={criterion}
                control={control}
                name={`scores.${criterion}`}
                render={({ field, fieldState }) => {
                  const Icon = maintenanceReviewCriterionIcons[criterion]
                  const score = field.value ?? null
                  return (
                    <Box sx={reviewStyles.criterionCardSx(score !== null)}>
                      <Box sx={reviewStyles.criterionIconSx}>
                        <Icon aria-hidden />
                      </Box>
                      <Box sx={reviewStyles.criterionTextSx}>
                        <Typography
                          id={`maintenance-review-${criterion}`}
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
                          name={`maintenance-review-${criterion}`}
                          value={score}
                          onChange={(_, value) => field.onChange(value)}
                          onBlur={field.onBlur}
                          size="large"
                          sx={reviewStyles.ratingSx}
                          getLabelText={(value) => t('starLabel', { count: value })}
                          aria-labelledby={`maintenance-review-${criterion}`}
                        />
                        <Typography sx={reviewStyles.scoreLabelSx} aria-live="polite">
                          {score === null ? '' : t(maintenanceReviewScoreLabelKeys[score - 1])}
                        </Typography>
                      </Box>
                      {fieldState.error && (
                        <FormHelperText error sx={reviewStyles.criterionErrorSx}>
                          {fieldState.error.message}
                        </FormHelperText>
                      )}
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
                  helperText={fieldState.error?.message}
                />
              )}
            />
            <Typography sx={reviewStyles.commentCounterSx}>
              {t('dialog.commentCount', {
                count: reviewCommentLength(comment),
                maximum: REVIEW_COMMENT_MAX_LENGTH,
              })}
            </Typography>
            {deadline && (
              <Alert severity="info">
                {t(`dialog.${mode}Info`, {
                  date: formatter.dateTime(lastDayBefore(deadline), 'short'),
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
