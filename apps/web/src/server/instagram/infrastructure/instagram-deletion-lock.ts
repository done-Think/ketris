import type { Prisma } from '@prisma/client'
import { InstagramError } from '../domain/errors'

// Serializes a Meta user's deletion with every write that starts new Instagram work for that user.
export async function lockInstagramDeletion(tx: Prisma.TransactionClient, oauthUserId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`instagram-deletion:${oauthUserId}`}, 0))`
}

export async function pendingInstagramDeletion(tx: Prisma.TransactionClient, oauthUserId: string) {
  await lockInstagramDeletion(tx, oauthUserId)
  return (
    (await tx.instagramDeletionRequest.count({ where: { oauthUserId, status: 'PENDING' } })) > 0
  )
}

export async function assertNoInstagramDeletion(tx: Prisma.TransactionClient, oauthUserId: string) {
  if (await pendingInstagramDeletion(tx, oauthUserId))
    throw new InstagramError(
      'INSTAGRAM_DELETION_PENDING',
      'A exclusão dos dados desta conta do Instagram ainda está em andamento. Tente novamente mais tarde.',
      409,
    )
}
