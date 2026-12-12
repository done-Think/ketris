import { vi, type Mock } from 'vitest'

export function transactionalPrismaMock<T extends object>(models: T) {
  return {
    ...models,
    instagramDeletionRequest: { count: vi.fn() },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  }
}

export function runTransactionsInline(client: object, pendingDeletions = 0) {
  const db = client as {
    $transaction: Mock
    $executeRaw: Mock
    instagramDeletionRequest: { count: Mock }
  }
  db.$transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run(client))
  db.$executeRaw.mockResolvedValue(0)
  db.instagramDeletionRequest.count.mockResolvedValue(pendingDeletions)
}
