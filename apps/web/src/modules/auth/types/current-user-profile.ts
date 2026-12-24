import type { ReactNode } from 'react'
import type { z } from 'zod'

import type { AppLocale } from '@/i18n/types/locale.types'
import type { TenantUser } from './user'
import type {
  createPasswordRecoverySchema,
  createVerificationCodeSchema,
} from '../schemas/password-recovery-schema'

import type {
  createChangeOwnPasswordSchema,
  createCurrentUserProfileSchema,
} from '../schemas/current-user-profile-schema'

export type CurrentUserProfileValues = z.infer<ReturnType<typeof createCurrentUserProfileSchema>>
export type ChangeOwnPasswordValues = z.infer<ReturnType<typeof createChangeOwnPasswordSchema>>

export interface ChangeOwnPasswordPayload {
  currentPassword: string
  password: string
}

export interface CurrentUserProfileSlots {
  plan?: ReactNode
  integrations?: ReactNode
}

export interface CurrentUserProfilePageProps {
  slots?: CurrentUserProfileSlots
}

export interface CurrentUserProfileFormProps {
  user: TenantUser
}

export interface EmailChangeDialogProps {
  onClose: () => void
}

export interface EmailChangeRequestPayload {
  email: string
  locale: AppLocale
}

export interface EmailChangeConfirmPayload {
  email: string
  code: string
}

export type EmailChangeValues = z.infer<ReturnType<typeof createPasswordRecoverySchema>>
export type EmailChangeCodeValues = z.infer<ReturnType<typeof createVerificationCodeSchema>>
