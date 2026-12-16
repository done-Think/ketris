import type {
  AgencyLateFeeSettings,
  Charge,
  ChargeReceipt,
  Contract,
  Prisma,
  Property,
  ContractParty,
} from '@prisma/client'

export type ChargeWithRelations = Charge & {
  currentReceipt: Pick<
    ChargeReceipt,
    'id' | 'fileName' | 'contentType' | 'sizeBytes' | 'createdAt'
  > | null
  contract:
    | (Contract & {
        property: Pick<Property, 'id' | 'title'> & {
          address: { street: string; neighborhood: string; city: string } | null
        }
        parties: Pick<ContractParty, 'name' | 'email'>[]
      })
    | null
  tenant: {
    lateFeeSettings: Pick<AgencyLateFeeSettings, 'lateFeeRate' | 'monthlyInterestRate'> | null
  }
}

export type ReceivableMonthTotalsRow = {
  month: Date
  billed: Prisma.Decimal
  open: Prisma.Decimal
  overdue: Prisma.Decimal
}
