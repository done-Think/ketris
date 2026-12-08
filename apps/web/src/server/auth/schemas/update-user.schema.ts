import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'

import { isValidCnpj } from '@shared/schemas/cnpj-schema'
import { isValidCpf } from '@shared/schemas/cpf-schema'
import { isValidDocument } from '@shared/schemas/document-schema'
import { digitsOnly } from '@shared/lib/utils/digits'
import { authenticatedUserResponseSchema, tenantMemberRoleSchema } from './user.schema'

export const updateUserRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    email: z.string().trim().max(254).email().optional(),
    phone: z
      .string()
      .trim()
      .max(32)
      .refine((value) => {
        const digits = digitsOnly(value)
        return digits.length === 10 || digits.length === 11
      }, validationRefinement('phoneInvalid'))
      .nullable()
      .optional(),
    creci: z.string().trim().max(32).nullable().optional(),
    cpf: z
      .string()
      .trim()
      .refine(isValidCpf, validationRefinement('cpfInvalid'))
      .transform(digitsOnly)
      .optional(),
    document: z
      .string()
      .trim()
      .refine(isValidDocument, validationRefinement('documentInvalid'))
      .transform(digitsOnly)
      .optional(),
    cnpj: z
      .string()
      .trim()
      .refine(isValidCnpj, validationRefinement('cnpjInvalid'))
      .transform(digitsOnly)
      .optional(),
    avatarUrl: z.string().min(1).nullable().optional(),
    role: tenantMemberRoleSchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.phone !== undefined ||
      data.creci !== undefined ||
      data.cpf !== undefined ||
      data.document !== undefined ||
      data.cnpj !== undefined ||
      data.name !== undefined ||
      data.email !== undefined ||
      data.avatarUrl !== undefined ||
      data.role !== undefined,
    {
      ...validationRefinement('updateRequired'),
    },
  )
  .openapi('UpdateUserRequest')

export const updateUserResponseSchema = z
  .object({
    user: authenticatedUserResponseSchema,
  })
  .openapi('UpdateUserResponse')
