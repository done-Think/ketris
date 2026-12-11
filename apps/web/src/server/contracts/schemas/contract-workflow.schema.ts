import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'
import { locales } from '@/i18n/routing'
import {
  createContractRequestSchema,
  contractAmountSchema,
  refineDistinctContractParties,
} from './contract-input.schema'
import { contractActorSchema, contractStatusSchema } from './contract.schema'

export const editContractRequestSchema = createContractRequestSchema
  .innerType()
  .omit({ opportunityId: true })
  .extend({ amount: contractAmountSchema })
  .strict()
  .refine((value) => value.endDate > value.startDate, {
    ...validationRefinement('endAfterStart'),
    path: ['endDate'],
  })
  .superRefine(refineDistinctContractParties)
  .openapi('EditContractRequest')

export const transitionContractRequestSchema = z
  .object({ reason: z.string().trim().min(1).max(10000) })
  .strict()
  .openapi('TransitionContractRequest')
export const adjustContractRentRequestSchema = z
  .object({
    amount: contractAmountSchema,
    effectiveFrom: z
      .string()
      .date()
      .transform((value) => new Date(`${value}T00:00:00.000Z`))
      .openapi({ type: 'string', format: 'date', example: '2027-02-05' }),
    reason: z.string().trim().max(1000).nullish(),
    locale: z.enum(locales).default('pt-BR').openapi({ example: 'pt-BR' }),
  })
  .strict()
  .openapi('AdjustContractRentRequest')
export const adjustContractRentResponseSchema = z
  .object({
    contract: z.unknown().openapi({ description: 'Contrato atualizado.' }),
    adjustedCharges: z.number().int().nonnegative(),
    emailsNotSent: z.number().int().nonnegative(),
  })
  .openapi('AdjustContractRentResponse')
export const signContractPartyRequestSchema = z
  .object({ documentId: z.string().trim().min(1) })
  .strict()
  .openapi('SignContractPartyRequest')
export const contractHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict()
  .openapi('ContractHistoryQuery')
export const contractHistoryEntrySchema = z
  .object({
    id: z.string(),
    action: z.enum([
      'CREATED',
      'UPDATED',
      'MANUAL_SIGNATURE_REGISTERED',
      'DOCUMENT_UPLOADED',
      'CANCELLED',
      'CLOSED',
      'IMPORTED',
    ]),
    actor: contractActorSchema.nullable(),
    actorType: z.enum(['USER', 'SYSTEM']),
    changedFields: z.array(z.string()),
    fromStatus: contractStatusSchema.nullable(),
    toStatus: contractStatusSchema.nullable(),
    reason: z.string().nullable(),
    documentId: z.string().nullable(),
    createdAt: z.string(),
  })
  .openapi('ContractHistoryEntry')
export const contractHistoryResponseSchema = z
  .object({
    items: z.array(contractHistoryEntrySchema),
    totalCount: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
  })
  .openapi('ContractHistoryResponse')
