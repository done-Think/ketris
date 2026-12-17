import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  adjustmentIndexSchema,
  contractAmountSchema,
  contractDueDaySchema,
  contractGuaranteeTypeSchema,
  contractPartyInputSchema,
  contractTypeSchema,
  refineDistinctContractParties,
} from '@server/contracts/public/contract-input-schemas'
import { validationRefinement } from '@server/shared/http/validation-messages'
import type { AppLocale } from '@/i18n/types/locale.types'
import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'
import { spreadsheetOptionLabels } from '../config/spreadsheet-labels'
import type { SpreadsheetLabels } from '../types/spreadsheet-column'
import { resolveSpreadsheetOption } from '../domain/spreadsheet-header'
import {
  importCommitRequestSchema,
  importPreviewResponseSchema,
  importRowNumberSchema,
} from './import-result.schema'
import {
  blankToNull,
  spreadsheetCodeCellSchema,
  spreadsheetDateCellSchema,
  spreadsheetDecimalCellSchema,
  spreadsheetTextCellSchema,
} from './spreadsheet-cell.schema'

const party = contractPartyInputSchema.shape

const contractImportPartySchema = z
  .object({
    name: spreadsheetTextCellSchema.pipe(party.name),
    cpf: party.cpf,
    email: party.email,
    phone: party.phone.nullable(),
  })
  .strict()

const contractImportFields = z.object({
  code: spreadsheetCodeCellSchema,
  propertyCode: spreadsheetCodeCellSchema,
  type: contractTypeSchema,
  amount: contractAmountSchema,
  dueDay: contractDueDaySchema,
  startDate: z.string().date(),
  endDate: z.string().date(),
  adjustmentIndex: adjustmentIndexSchema,
  guaranteeType: contractGuaranteeTypeSchema,
  notes: z.string().trim().min(1).max(10000).pipe(spreadsheetTextCellSchema).nullable(),
  owner: contractImportPartySchema,
  tenant: contractImportPartySchema,
  guarantor: contractImportPartySchema.nullable(),
})

function refineContractImport(
  value: z.infer<typeof contractImportFields>,
  context: z.RefinementCtx,
) {
  if (value.endDate <= value.startDate)
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      ...validationRefinement('endAfterStart'),
    })
  else if (value.endDate < calendarDateInTimeZone(new Date()).toISOString().slice(0, 10))
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      ...validationRefinement('spreadsheetContractEnded'),
    })
  if (value.guaranteeType === 'GUARANTOR' && !value.guarantor)
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['guarantor', 'name'],
      ...validationRefinement('spreadsheetGuarantorRequired'),
    })
  refineDistinctContractParties(value, context)
}

export const contractImportDataSchema = contractImportFields
  .strict()
  .superRefine(refineContractImport)
  .openapi('ContractImportData')

export const contractImportRowSchema = contractImportFields
  .extend({ rowNumber: importRowNumberSchema })
  .strict()
  .superRefine(refineContractImport)
  .openapi('ContractImportRow')

const typeLabels = spreadsheetOptionLabels(
  contractTypeSchema.options,
  (messages, type) => messages.values.contractType[type],
)
const adjustmentIndexLabels = spreadsheetOptionLabels(
  adjustmentIndexSchema.options,
  (messages, index) => messages.values.adjustmentIndex[index],
)
const guaranteeTypeLabels = spreadsheetOptionLabels(
  contractGuaranteeTypeSchema.options,
  (messages, guarantee) => messages.values.guaranteeType[guarantee],
)

function nestedParty(
  name: string | null,
  cpf: string | null,
  email: string | null,
  phone: string | null,
) {
  return { name: name ?? undefined, cpf: cpf ?? undefined, email: email ?? undefined, phone }
}

export function contractImportSheetSchema(locale: AppLocale) {
  const field = contractImportFields.shape
  const partyField = contractImportPartySchema.shape
  const cell = z.string()
  const optionalText = cell.transform(blankToNull)
  const decimal = spreadsheetDecimalCellSchema(locale)
  const date = spreadsheetDateCellSchema(locale).transform((value) =>
    value.toISOString().slice(0, 10),
  )
  const option = <Option extends string>(
    options: readonly Option[],
    labels: Record<Option, SpreadsheetLabels>,
  ) => cell.transform((value) => resolveSpreadsheetOption(value, options, labels))
  const party = {
    name: cell.pipe(partyField.name),
    cpf: cell.pipe(partyField.cpf),
    email: cell.pipe(partyField.email),
    phone: optionalText.pipe(partyField.phone),
  }
  const guarantor = {
    name: optionalText.pipe(partyField.name.nullable()),
    cpf: optionalText.pipe(partyField.cpf.nullable()),
    email: optionalText.pipe(partyField.email.nullable()),
    phone: optionalText.pipe(partyField.phone),
  }
  return z
    .object({
      code: cell.pipe(field.code),
      propertyCode: cell.pipe(field.propertyCode),
      type: option(contractTypeSchema.options, typeLabels).pipe(field.type),
      amount: decimal.pipe(field.amount),
      dueDay: decimal.pipe(field.dueDay),
      startDate: date,
      endDate: date,
      adjustmentIndex: option(adjustmentIndexSchema.options, adjustmentIndexLabels).pipe(
        field.adjustmentIndex,
      ),
      guaranteeType: option(contractGuaranteeTypeSchema.options, guaranteeTypeLabels).pipe(
        field.guaranteeType,
      ),
      notes: optionalText.pipe(field.notes),
      ownerName: party.name,
      ownerCpf: party.cpf,
      ownerEmail: party.email,
      ownerPhone: party.phone,
      tenantName: party.name,
      tenantCpf: party.cpf,
      tenantEmail: party.email,
      tenantPhone: party.phone,
      guarantorName: guarantor.name,
      guarantorCpf: guarantor.cpf,
      guarantorEmail: guarantor.email,
      guarantorPhone: guarantor.phone,
    })
    .transform(
      ({
        ownerName,
        ownerCpf,
        ownerEmail,
        ownerPhone,
        tenantName,
        tenantCpf,
        tenantEmail,
        tenantPhone,
        guarantorName,
        guarantorCpf,
        guarantorEmail,
        guarantorPhone,
        ...contract
      }) => ({
        ...contract,
        owner: nestedParty(ownerName, ownerCpf, ownerEmail, ownerPhone),
        tenant: nestedParty(tenantName, tenantCpf, tenantEmail, tenantPhone),
        guarantor:
          guarantorName || guarantorCpf || guarantorEmail || guarantorPhone
            ? nestedParty(guarantorName, guarantorCpf, guarantorEmail, guarantorPhone)
            : null,
      }),
    )
    .pipe(contractImportDataSchema)
}

export const contractImportPreviewResponseSchema = importPreviewResponseSchema(
  contractImportDataSchema,
  'ContractImportPreviewResponse',
)

export const contractImportCommitRequestSchema = importCommitRequestSchema(
  contractImportRowSchema,
  'ContractImportCommitRequest',
)
