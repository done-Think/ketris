import '@server/openapi/zod-extend'
import { z } from 'zod'

import { createNewPasswordSchema } from '@shared/schemas/new-password-schema'

import { authenticatedPlatformAdminSchema } from './platform-admin.schema'

export const createPlatformAdminRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(120).openapi({ example: 'Sócio Ketris' }),
    email: z.string().trim().max(254).email().openapi({ example: 'socio@ketris.dev' }),
    password: createNewPasswordSchema((key) =>
      key === 'passwordTooLong'
        ? 'Senha muito longa. Use menos caracteres.'
        : 'Senha deve ter pelo menos 8 caracteres.',
    ).openapi({ example: 'trocar-em-desenvolvimento' }),
    role: z.enum(['ADMIN', 'ADMIN_AGENT', 'AGENT']).openapi({ example: 'ADMIN' }),
  })
  .strict()
  .openapi('CreatePlatformAdminRequest')

export const createPlatformAdminResponseSchema = z
  .object({
    admin: authenticatedPlatformAdminSchema,
  })
  .openapi('CreatePlatformAdminResponse')
