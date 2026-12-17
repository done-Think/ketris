import { validationRefinement } from '@server/shared/http/validation-messages'
import '@server/openapi/zod-extend'
import { z } from 'zod'
import { contractDateSchema } from './contract-date.schema'
import { isValidPhone } from '@shared/schemas/phone-schema'
import { isValidCpf } from '@shared/schemas/cpf-schema'
import { digitsOnly } from '@shared/lib/utils/digits'
import {
  lateFeeRateSchema,
  monthlyInterestRateSchema,
} from '@server/financial/public/late-fee-rate-schemas'
import type { ContractPartiesIdentity } from '../types/contract-parties-identity'
import {
  adjustmentIndexSchema,
  contractGuaranteeTypeSchema,
  contractStatusSchema,
  contractTypeSchema,
} from './contract.schema'

export const contractPartyInputSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    cpf: z.string().trim().min(1).refine(isValidCpf, validationRefinement('cpfInvalid')),
    email: z.string().trim().email().max(254),
    phone: z
      .string()
      .trim()
      .min(1)
      .refine(isValidPhone, validationRefinement('phoneInvalid'))
      .refine((value) => value.length <= 32, validationRefinement('stringMax', { maximum: 32 })),
  })
  .strict()

export function refineDistinctContractParties(
  value: ContractPartiesIdentity,
  context: z.RefinementCtx,
) {
  const owner = digitsOnly(value.owner.cpf)
  const tenant = digitsOnly(value.tenant.cpf)
  const guarantor = value.guarantor ? digitsOnly(value.guarantor.cpf) : null

  if (owner === tenant) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['tenant', 'cpf'],
      ...validationRefinement('contractPartiesSamePerson'),
    })
  }

  if (guarantor && (guarantor === owner || guarantor === tenant)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['guarantor', 'cpf'],
      ...validationRefinement('contractPartiesSamePerson'),
    })
  }
}

export const linkContractPartyUserRequestSchema = z
  .object({ email: z.string().trim().email().max(254) })
  .strict()
  .openapi('LinkContractPartyUserRequest')

export const contractAmountSchema = z.number().min(0.01).max(9999999999.99).multipleOf(0.01)

export const contractDueDaySchema = z.number().int().min(1).max(31)

export const createContractRequestSchema = z
  .object({
    opportunityId: z.string().trim().min(1),
    amount: contractAmountSchema.optional(),
    type: contractTypeSchema,
    dueDay: contractDueDaySchema,
    startDate: contractDateSchema,
    endDate: contractDateSchema,
    adjustmentIndex: adjustmentIndexSchema,
    guaranteeType: contractGuaranteeTypeSchema,
    notes: z.string().trim().min(1).max(10000).nullable().optional(),
    lateFeeRate: lateFeeRateSchema.nullable().optional().openapi({
      description:
        'Multa por atraso em percentual. Omitido: copia o padrão da conta, se ele já foi definido. Nulo: segue o padrão da conta.',
    }),
    monthlyInterestRate: monthlyInterestRateSchema.nullable().optional().openapi({
      description:
        'Juros ao mês em percentual. Omitido: copia o padrão da conta, se ele já foi definido. Nulo: segue o padrão da conta.',
    }),
    owner: contractPartyInputSchema,
    tenant: contractPartyInputSchema,
    guarantor: contractPartyInputSchema.nullable().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.endDate <= value.startDate) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        ...validationRefinement('endAfterStart'),
      })
    }
    refineDistinctContractParties(value, context)
  })
  .openapi('CreateContractRequest')

export const listContractsQuerySchema = z
  .object({
    status: contractStatusSchema.optional(),
    type: contractTypeSchema.optional(),
    propertyId: z.string().trim().min(1).optional(),
    search: z.string().trim().min(1).max(500).optional(),
    period: z.enum(['ALL', 'THIS_MONTH', 'NEXT_90_DAYS']).optional(),
    sortBy: z
      .enum(['property', 'tenant', 'amount', 'startDate', 'endDate', 'status', 'updatedAt'])
      .optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
    locale: z.enum(['pt-BR', 'en-US', 'es-ES']).optional(),
    page: z.coerce.number().int().positive().optional(),
    pageSize: z.coerce.number().int().positive().max(100).optional(),
  })
  .strict()
  .openapi('ListContractsQuery')
