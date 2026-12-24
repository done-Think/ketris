'use client'

import { Box, Button, CircularProgress, Pagination, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { DashboardStatusFilterButton } from '@shared/components/layout'
import {
  REVIEW_LIST_PAGE_SIZE,
  REVIEW_MODERATION_QUEUE_STATUSES,
} from '@shared/contracts/reviews/review-moderation'
import { reviewPageCount } from '@shared/utils/review-list'

import { usePlatformActor } from '../hooks/use-platform-actor'
import {
  useReviewModerationQueue,
  useReviewModerationSummary,
} from '../hooks/use-review-moderation'
import { useReviewModerationFilters } from '../hooks/use-review-moderation-filters'
import { styles } from '../styles/review-moderation.styles'
import { PlatformPageLayout } from './PlatformPageLayout'
import { ReviewModerationDialog } from './review-moderation/ReviewModerationDialog'
import { ReviewModerationTable } from './review-moderation/ReviewModerationTable'

export function PlatformReviewModerationPage() {
  const t = useTranslations('platform.reviewModeration')
  const { canModerateReviews } = usePlatformActor()
  const { tab, page, setTab, setPage } = useReviewModerationFilters()
  const queue = useReviewModerationQueue({ status: tab, page, pageSize: REVIEW_LIST_PAGE_SIZE })
  const summary = useReviewModerationSummary()
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const items = queue.data?.items ?? []
  const pageCount = queue.data ? reviewPageCount(queue.data.total, queue.data.pageSize) : 1

  function handleDecided() {
    if (tab !== 'pending') return
    void queue.refetch().then(({ data }) => {
      if (data && data.items.length === 0 && data.total > 0)
        setPage(reviewPageCount(data.total, data.pageSize))
    })
  }

  function content() {
    if (!canModerateReviews) return <Typography sx={styles.state}>{t('forbidden')}</Typography>
    if (queue.isPending)
      return (
        <Box sx={styles.loading}>
          <CircularProgress size={28} aria-label={t('loading')} />
        </Box>
      )
    if (queue.isError) return <Typography sx={styles.state}>{t('loadError')}</Typography>
    if (items.length === 0 && queue.data && queue.data.total > 0)
      return (
        <Box sx={styles.state}>
          <Typography>{t('pageEmpty')}</Typography>
          <Button onClick={() => setPage(pageCount)}>
            {t('pagination.page', { page: pageCount })}
          </Button>
        </Box>
      )
    if (items.length === 0) return <Typography sx={styles.state}>{t(`empty.${tab}`)}</Typography>

    return <ReviewModerationTable tab={tab} items={items} onAnalyze={setReviewingId} />
  }

  return (
    <PlatformPageLayout
      title={t('title')}
      subtitle={t('subtitle')}
      action={
        canModerateReviews ? (
          <Box role="group" aria-label={t('tabsLabel')} sx={styles.tabs}>
            {REVIEW_MODERATION_QUEUE_STATUSES.map((option) => (
              <DashboardStatusFilterButton
                key={option}
                active={tab === option}
                count={option === 'pending' ? summary.data?.pending : undefined}
                onClick={() => setTab(option)}
              >
                {t(`tabs.${option}`)}
              </DashboardStatusFilterButton>
            ))}
          </Box>
        ) : null
      }
    >
      <Box sx={styles.panel}>
        {content()}
        {pageCount > 1 ? (
          <Box sx={styles.pagination}>
            <Pagination
              count={pageCount}
              page={Math.min(page, pageCount)}
              onChange={(_, nextPage) => setPage(nextPage)}
              getItemAriaLabel={(type, item) =>
                type === 'start-ellipsis' || type === 'end-ellipsis'
                  ? t('pagination.ellipsis')
                  : t(`pagination.${type}`, { page: item ?? 0 })
              }
            />
          </Box>
        ) : null}
      </Box>
      {reviewingId ? (
        <ReviewModerationDialog
          reviewId={reviewingId}
          onDecided={handleDecided}
          onClose={() => setReviewingId(null)}
        />
      ) : null}
    </PlatformPageLayout>
  )
}
