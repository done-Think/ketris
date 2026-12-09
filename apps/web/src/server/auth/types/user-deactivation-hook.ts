import type { Prisma } from '@prisma/client'

export interface UserDeparture {
  tenantId: string
  userId: string
  actorId: string | null
}

/**
 * Runs inside the transaction that deactivates a user or takes them out of the broker role, so
 * other modules can clean up what depends on that user without auth importing them. The
 * composition root decides which hooks run.
 */
export type UserDeactivationHook = (
  tx: Prisma.TransactionClient,
  departure: UserDeparture,
) => Promise<void>
