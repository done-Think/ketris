import type { components } from '@shared/types/generated/api'
import type { z } from 'zod'

import type { buildVisitReviewSchema } from '../schemas/visit-review-schema'

export type InvitationReview = components['schemas']['InvitationReview']

export type InvitationReviewRequest = components['schemas']['InvitationReviewRequest']

export type VisitReviewFormValues = z.output<ReturnType<typeof buildVisitReviewSchema>>

export type VisitReviewFormInput = z.input<ReturnType<typeof buildVisitReviewSchema>>

export type VisitReviewSubmitMode = 'create' | 'update'

export type VisitReviewMutationInput = {
  mode: VisitReviewSubmitMode
  payload: InvitationReviewRequest
}

export type VisitReviewPageProps = {
  token: string
  initialScore: number | null
}

export type VisitReviewFormProps = {
  review: InvitationReview
  initialScore: number | null
  mode: VisitReviewSubmitMode
  isPending: boolean
  errorMessage: string | null
  onSubmit: (values: VisitReviewFormValues) => void
  onCancel?: () => void
}

export type VisitReviewThanksProps = {
  review: InvitationReview
  onEdit: () => void
}

export type VisitReviewScoreFieldProps = {
  name: 'broker' | 'agency'
  role: string
  personName: string
  disabled: boolean
}
