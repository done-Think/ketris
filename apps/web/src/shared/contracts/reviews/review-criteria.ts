export const REVIEW_CRITERIA = [
  'QUALITY',
  'DEADLINE',
  'PRICE',
  'SERVICE',
  'RESOLUTION',
  'OVERALL',
  'MAINTENANCE_SPEED',
  'BILLING_CLARITY',
] as const

export const MAINTENANCE_REVIEW_CRITERIA = [
  'QUALITY',
  'DEADLINE',
  'PRICE',
  'SERVICE',
  'RESOLUTION',
] as const satisfies readonly (typeof REVIEW_CRITERIA)[number][]

export const HEADLINE_REVIEW_CRITERION = 'OVERALL'
