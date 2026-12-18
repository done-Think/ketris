import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import type { OwnerStatementRepository } from '../../../application/ports/owner-statement-repository.port'
import { GetOwnerStatementUseCase } from '../../../application/use-cases/get-owner-statement.use-case'

const repository = (): OwnerStatementRepository => ({
  findStatementSource: vi.fn().mockResolvedValue({ contracts: [], charges: [] }),
})

const actor = { actorId: 'user-1', actorTenantId: 'tenant-1', actorRole: 'PROPERTY_OWNER' as const }

describe('GetOwnerStatementUseCase', () => {
  it('uses the current month in São Paulo when none is given', async () => {
    const repo = repository()
    const useCase = new GetOwnerStatementUseCase(repo, () => new Date('2026-12-01T02:00:00.000Z'))

    const statement = await useCase.execute(actor)

    expect(repo.findStatementSource).toHaveBeenCalledWith(
      { userId: 'user-1', ownedPropertiesTenantId: 'tenant-1' },
      { year: 2026, month: 10 },
    )
    expect(statement).toEqual({
      month: { year: 2026, month: 10 },
      properties: [],
      totals: { rent: 0, lateFees: 0, received: 0, open: 0 },
    })
  })

  it('reads the month that was asked', async () => {
    const repo = repository()
    await new GetOwnerStatementUseCase(repo).execute({ ...actor, month: { year: 2026, month: 2 } })

    expect(repo.findStatementSource).toHaveBeenCalledWith(expect.anything(), {
      year: 2026,
      month: 2,
    })
  })

  it('does not read anything for a role without access', async () => {
    const repo = repository()

    await expect(
      new GetOwnerStatementUseCase(repo).execute({ ...actor, actorRole: 'AGENT' }),
    ).rejects.toThrow(ForbiddenError)
    expect(repo.findStatementSource).not.toHaveBeenCalled()
  })
})
