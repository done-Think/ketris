'use client'

import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined'
import { Box, Button, Link as MuiLink, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Link } from '@/i18n/navigation'
import { reviewRulesHref } from '@shared/config/review-rules'

import { usePublicReviewComments } from '../../hooks/use-public-review-comments'
import { styles } from '../../styles/public-review-comments.styles'
import type { PublicReviewCommentsProps } from '../../types/review-comments'
import { PublicReviewCommentCard } from './PublicReviewCommentCard'
import { ReviewReportDialog } from './ReviewReportDialog'

export function PublicReviewComments({
  profileId,
  subjectName,
  subjectType,
}: PublicReviewCommentsProps) {
  const t = useTranslations('marketplace.publicProfile.comments')
  const query = usePublicReviewComments(subjectType === 'AGENCY' ? 'agency' : 'broker', profileId)
  const [reportingId, setReportingId] = useState<string | null>(null)
  const pages = query.data?.pages ?? []
  const comments = pages.flatMap((page) => page.items)
  if (comments.length === 0) return null

  return (
    <Box component="section" aria-labelledby="public-review-comments-title" sx={styles.section}>
      <Box sx={styles.header}>
        <Typography id="public-review-comments-title" component="h3" sx={styles.title}>
          {t('title')}
        </Typography>
        <Typography sx={styles.count}>{t('count', { count: pages[0]?.total ?? 0 })}</Typography>
      </Box>
      <Box component="ul" sx={styles.list}>
        {comments.map((comment) => (
          <PublicReviewCommentCard
            key={comment.id}
            comment={comment}
            subjectName={subjectName}
            subjectType={subjectType}
            onReport={setReportingId}
          />
        ))}
      </Box>
      {query.hasNextPage ? (
        <Button
          variant="outlined"
          color="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
          sx={styles.loadMore}
        >
          {t('loadMore')}
        </Button>
      ) : null}
      <Box sx={styles.footer}>
        <ShieldOutlinedIcon sx={styles.footerIcon} aria-hidden />
        <Typography sx={styles.footerText}>
          {t.rich('rules', {
            link: (chunks) => (
              <MuiLink component={Link} href={reviewRulesHref} sx={styles.footerLink}>
                {chunks}
              </MuiLink>
            ),
          })}
        </Typography>
      </Box>
      {reportingId ? (
        <ReviewReportDialog reviewId={reportingId} onClose={() => setReportingId(null)} />
      ) : null}
    </Box>
  )
}
