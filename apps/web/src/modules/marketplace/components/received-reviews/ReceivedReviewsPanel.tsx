'use client'

import { Box, Button, Pagination, Skeleton, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { DashboardStatusFilterButton } from '@shared/components/layout'
import {
  RECEIVED_REVIEW_FILTERS,
  REVIEW_LIST_PAGE_SIZE,
} from '@shared/contracts/reviews/review-moderation'
import { describeApiError } from '@shared/utils/api-error'
import { pageAfterRemovingOne, reviewPageCount } from '@shared/utils/review-list'

import { useReceivedReviews } from '../../hooks/use-received-reviews'
import { useReceivedReviewsFilters } from '../../hooks/use-received-reviews-filters'
import { getEditorPanelStyles } from '../../styles/public-profile-editor.styles'
import { styles } from '../../styles/received-reviews.styles'
import type { ReceivedReviewAction, ReceivedReviewsPanelProps } from '../../types/received-reviews'
import { ReceivedReviewRow } from './ReceivedReviewRow'
import { ReviewDisputeDialog } from './ReviewDisputeDialog'

export function ReceivedReviewsPanel({ subject, pathname }: ReceivedReviewsPanelProps) {
  const t = useTranslations('marketplace.receivedReviews')
  const { filter, page, setFilter, setPage } = useReceivedReviewsFilters(pathname)
  const query = useReceivedReviews({ subject, filter, page, pageSize: REVIEW_LIST_PAGE_SIZE })
  const [action, setAction] = useState<ReceivedReviewAction | null>(null)
  if (query.isError && describeApiError(query.error).kind === 'forbidden') return null

  const reviews = query.data?.items ?? []
  const disputing =
    action?.kind === 'dispute' ? reviews.find((review) => review.id === action.reviewId) : undefined
  const pageCount = query.data ? reviewPageCount(query.data.total, query.data.pageSize) : 1

  function handleReplied() {
    if (filter !== 'unanswered') return
    const nextPage = pageAfterRemovingOne(page, reviews.length)
    if (nextPage !== page) setPage(nextPage)
  }

  function content() {
    if (query.isPending) return <Skeleton variant="rounded" height={120} />
    if (query.isError)
      return (
        <Box sx={styles.state}>
          <Typography>{t('loadError')}</Typography>
          <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
        </Box>
      )
    if (reviews.length === 0 && query.data && query.data.total > 0)
      return (
        <Box sx={styles.state}>
          <Typography>{t('pageEmpty')}</Typography>
          <Button onClick={() => setPage(pageCount)}>
            {t('pagination.page', { page: pageCount })}
          </Button>
        </Box>
      )
    if (reviews.length === 0)
      return <Typography sx={styles.state}>{t(`empty.${filter}`)}</Typography>

    return (
      <Box component="ul" sx={styles.list}>
        {reviews.map((review) => (
          <ReceivedReviewRow
            key={review.id}
            review={review}
            showSubject={subject === 'agency'}
            replying={action?.kind === 'reply' && action.reviewId === review.id}
            onReply={() => setAction({ kind: 'reply', reviewId: review.id })}
            onCancelReply={() => setAction(null)}
            onReplied={handleReplied}
            onDispute={() => setAction({ kind: 'dispute', reviewId: review.id })}
          />
        ))}
      </Box>
    )
  }

  return (
    <Box component="section" aria-labelledby="received-reviews-title" sx={styles.panel}>
      <Box sx={getEditorPanelStyles()}>
        <Box sx={styles.header}>
          <Box>
            <Typography id="received-reviews-title" component="h2" sx={styles.title}>
              {t('title')}
            </Typography>
            <Typography sx={styles.subtitle}>{t('subtitle')}</Typography>
          </Box>
          <Box role="group" aria-label={t('filtersLabel')} sx={styles.filters}>
            {RECEIVED_REVIEW_FILTERS.map((option) => (
              <DashboardStatusFilterButton
                key={option}
                active={filter === option}
                count={filter === option ? query.data?.total : undefined}
                onClick={() => {
                  setAction(null)
                  setFilter(option)
                }}
              >
                {t(`filters.${option}`)}
              </DashboardStatusFilterButton>
            ))}
          </Box>
        </Box>
        {content()}
        {pageCount > 1 ? (
          <Box sx={styles.pagination}>
            <Pagination
              count={pageCount}
              page={Math.min(page, pageCount)}
              onChange={(_, nextPage) => {
                setAction(null)
                setPage(nextPage)
              }}
              getItemAriaLabel={(type, item) =>
                type === 'start-ellipsis' || type === 'end-ellipsis'
                  ? t('pagination.ellipsis')
                  : t(`pagination.${type}`, { page: item ?? 0 })
              }
            />
          </Box>
        ) : null}
      </Box>
      {disputing ? (
        <ReviewDisputeDialog review={disputing} onClose={() => setAction(null)} />
      ) : null}
    </Box>
  )
}
