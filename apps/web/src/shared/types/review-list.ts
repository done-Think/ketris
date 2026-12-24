import type { useFormatter } from 'next-intl'

export type ReviewChipTone = 'success' | 'warning' | 'neutral' | 'error'

export type ReviewAgeFormatter = Pick<ReturnType<typeof useFormatter>, 'relativeTime'>
