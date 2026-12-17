import { Prisma } from '@prisma/client'

export const notImportedContract = {
  auditEvents: { none: { action: 'IMPORTED' } },
} satisfies Prisma.ContractWhereInput

export const notImportedContractSql = Prisma.sql`
  NOT EXISTS (
    SELECT 1 FROM contract_audit_events ae
    WHERE ae."contractId" = c.id AND ae."tenantId" = c."tenantId" AND ae.action = 'IMPORTED'
  )`
