import type { Prisma } from '@prisma/client'

// Serializes every CRM mutation of a tenant. The key lives here so no other module copies it.
export async function lockCrmTenant(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:${tenantId}`}, 0))`
}
