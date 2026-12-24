'use client'

import { useTranslations } from 'next-intl'

import type { ReviewModerationSubject } from '../types/review-moderation'

export function useReviewModerationSubjects() {
  const t = useTranslations('platform.reviewModeration')

  function subjectLabel(subject: Omit<ReviewModerationSubject, 'reviewId'>) {
    return subject.subjectType === 'BROKER'
      ? t('subject.broker', { name: subject.subjectName })
      : subject.subjectName
  }

  function subjectsLabel(subjects: readonly ReviewModerationSubject[], tenantName: string) {
    const includesAgency = subjects.some((subject) => subject.subjectType === 'AGENCY')

    return [...(includesAgency ? [] : [tenantName]), ...subjects.map(subjectLabel)].join(' · ')
  }

  return { subjectLabel, subjectsLabel }
}
