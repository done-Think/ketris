import '@server/openapi/zod-extend'
import { z } from 'zod'

import { chargeStatusSchema } from './charge.schema'

const ownerStatementTotalsSchema = z
  .object({
    rent: z.number(),
    lateFees: z.number(),
    received: z.number(),
    open: z.number(),
  })
  .openapi('OwnerStatementTotals', {
    description:
      'rent: aluguel das cobranças pagas no mês; lateFees: multa e juros recebidos nelas; received: total recebido; open: cobranças em aberto que vencem no mês. Valores em BRL.',
  })

const ownerStatementReceivedChargeSchema = z
  .object({
    chargeId: z.string(),
    code: z.string(),
    contractCode: z.string().nullable(),
    dueDate: z.string(),
    paidAt: z.string(),
    rent: z.number(),
    lateFees: z.number(),
    received: z.number(),
  })
  .openapi('OwnerStatementReceivedCharge')

const ownerStatementOpenChargeSchema = z
  .object({
    chargeId: z.string(),
    code: z.string(),
    contractCode: z.string().nullable(),
    dueDate: z.string(),
    amount: z.number(),
    status: chargeStatusSchema,
  })
  .openapi('OwnerStatementOpenCharge')

const ownerStatementPropertySchema = z
  .object({
    propertyId: z.string(),
    propertyTitle: z.string(),
    propertyAddress: z.string().nullable(),
    agencyName: z.string(),
    contracts: z.array(z.object({ id: z.string(), code: z.string() })),
    received: z.array(ownerStatementReceivedChargeSchema),
    open: z.array(ownerStatementOpenChargeSchema),
    totals: ownerStatementTotalsSchema,
  })
  .openapi('OwnerStatementProperty')

export const ownerStatementSchema = z
  .object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    properties: z.array(ownerStatementPropertySchema),
    totals: ownerStatementTotalsSchema,
  })
  .openapi('OwnerStatement')
