'use client'

import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded'
import { Box, Container, Skeleton, Typography } from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

import { SiteFooter } from '@shared/components/layout'
import { extractErrorMessage } from '@shared/utils/error-message'

import { useMarketplaceNavigation } from '../../hooks/use-marketplace-navigation'
import { useSaveVisitReview, useVisitReview } from '../../hooks/use-visit-review'
import { styles } from '../../styles/visit-review.styles'
import type { VisitReviewFormValues, VisitReviewPageProps } from '../../types/visit-review'
import { toInvitationReviewRequest } from '../../utils/visit-review'
import { MarketplaceHeader } from '../MarketplaceHeader'
import { VisitReviewForm } from './VisitReviewForm'
import { VisitReviewThanks } from './VisitReviewThanks'

export function VisitReviewPage({ token, initialScore }: VisitReviewPageProps) {
  const t = useTranslations('marketplace.visitReview')
  const formatter = useFormatter()
  const { footerColumns, legalLinks } = useMarketplaceNavigation()
  const reviewQuery = useVisitReview(token)
  const saveMutation = useSaveVisitReview(token)
  const [editing, setEditing] = useState(false)
  const review = reviewQuery.data
  const errorMessage = saveMutation.error
    ? extractErrorMessage(saveMutation.error, t('errors.generic'), {
        REVIEW_ALREADY_EXISTS: t('errors.alreadyReviewed'),
        REVIEW_WINDOW_CLOSED: t('errors.closed'),
        REVIEW_EDIT_WINDOW_CLOSED: t('errors.editClosed'),
        REVIEW_LOCKED_BY_MODERATION: t('errors.locked'),
        REVIEW_INVITATION_NOT_FOUND: t('errors.notFound'),
      })
    : null

  function save(values: VisitReviewFormValues) {
    if (!review) return
    saveMutation.mutate(
      {
        mode: review.state === 'OPEN' ? 'create' : 'update',
        payload: toInvitationReviewRequest(review, values),
      },
      { onSuccess: () => setEditing(false) },
    )
  }

  function content() {
    if (reviewQuery.isPending) return <Skeleton variant="rounded" height={420} />
    if (!review)
      return (
        <Box sx={styles.stateBox}>
          <EventBusyRoundedIcon sx={[styles.stateIcon, styles.closedIcon]} />
          <Typography component="h2" sx={styles.stateTitle}>
            {t('notFoundTitle')}
          </Typography>
          <Typography sx={styles.stateText}>{t('notFoundText')}</Typography>
        </Box>
      )
    if (review.state === 'CLOSED')
      return (
        <Box sx={styles.stateBox}>
          <EventBusyRoundedIcon sx={[styles.stateIcon, styles.closedIcon]} />
          <Typography component="h2" sx={styles.stateTitle}>
            {t('closedTitle')}
          </Typography>
          <Typography sx={styles.stateText}>{t('closedText')}</Typography>
        </Box>
      )
    if (review.state === 'REVIEWED' && !editing)
      return (
        <VisitReviewThanks
          review={review}
          onEdit={() => {
            saveMutation.reset()
            setEditing(true)
          }}
        />
      )

    return (
      <VisitReviewForm
        key={review.state}
        review={review}
        initialScore={initialScore}
        mode={review.state === 'OPEN' ? 'create' : 'update'}
        isPending={saveMutation.isPending}
        errorMessage={errorMessage}
        onSubmit={save}
        onCancel={editing ? () => setEditing(false) : undefined}
      />
    )
  }

  return (
    <Box sx={styles.page}>
      <MarketplaceHeader />
      <Box component="main" sx={styles.main}>
        <Container maxWidth="sm">
          {review ? (
            <Box sx={styles.intro}>
              <Typography sx={styles.eyebrow}>{t('eyebrow')}</Typography>
              <Typography component="h1" sx={styles.title}>
                {t('title')}
              </Typography>
              <Typography sx={styles.subtitle}>
                {t('subtitle', {
                  property: review.propertyLabel ?? t('propertyFallback'),
                  date: formatter.dateTime(new Date(review.visitAt), {
                    day: 'numeric',
                    month: 'long',
                    timeZone: 'America/Sao_Paulo',
                  }),
                })}
              </Typography>
            </Box>
          ) : null}
          {content()}
        </Container>
      </Box>
      <SiteFooter columns={footerColumns} legalLinks={legalLinks} />
    </Box>
  )
}
