import { describe, expect, it, vi } from 'vitest'

import {
  CannotDeactivateSelfError,
  PortfolioTransferRequiredError,
  UserNotFoundError,
} from '../../../domain/errors'
import type { User } from '../../../domain/user.entity'
import type { UserPortfolioReader } from '../../../application/ports/user-portfolio-reader.port'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { DeactivateUserUseCase } from '../../../application/use-cases/deactivate-user.use-case'

const agent: User = {
  id: 'agent-1',
  tenantId: 'tenant-1',
  name: 'Agente',
  email: 'agent@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'AGENT',
  active: true,
  membershipApprovedAt: new Date(),
}

function createDeps(overrides?: { findById?: UserRepository['findById'] }, hasPortfolio = false) {
  const portfolioReader: UserPortfolioReader = {
    hasPortfolio: vi.fn().mockResolvedValue(hasPortfolio),
  }
  const userRepository: UserRepository = {
    findManyByEmail: vi.fn(),

    findById: overrides?.findById ?? vi.fn().mockResolvedValue(agent),
    findByEmail: vi.fn(),
    findManyByTenant: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn().mockResolvedValue({ ...agent, active: false }),
    approveMembership: vi.fn(),
  }

  return { userRepository, portfolioReader }
}

describe('DeactivateUserUseCase', () => {
  it('deactivates the user and revokes all their refresh tokens', async () => {
    const deps = createDeps()
    const useCase = new DeactivateUserUseCase(deps.userRepository, deps.portfolioReader)

    const result = await useCase.execute({
      actorId: 'admin-1',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      userId: agent.id,
    })

    expect(result.active).toBe(false)
    expect(deps.userRepository.deactivate).toHaveBeenCalledWith(agent.id, 'tenant-1', {
      kind: 'USER',
      id: 'admin-1',
    })
  })

  it('throws ForbiddenError when the actor is not OWNER', async () => {
    const deps = createDeps()
    const useCase = new DeactivateUserUseCase(deps.userRepository, deps.portfolioReader)

    await expect(
      useCase.execute({
        actorId: 'agent-2',
        actorTenantId: 'tenant-1',
        actorRole: 'AGENT',
        userId: agent.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(deps.userRepository.deactivate).not.toHaveBeenCalled()
  })

  it('throws CannotDeactivateSelfError when the actor tries to deactivate their own account', async () => {
    const deps = createDeps()
    const useCase = new DeactivateUserUseCase(deps.userRepository, deps.portfolioReader)

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        userId: 'admin-1',
      }),
    ).rejects.toThrow(CannotDeactivateSelfError)
    expect(deps.userRepository.deactivate).not.toHaveBeenCalled()
  })

  it('throws UserNotFoundError when the target does not exist or belongs to another tenant', async () => {
    const deps = createDeps({ findById: vi.fn().mockResolvedValue(null) })
    const useCase = new DeactivateUserUseCase(deps.userRepository, deps.portfolioReader)

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        userId: 'inexistente',
      }),
    ).rejects.toThrow(UserNotFoundError)
  })

  it('requires a portfolio transfer before deactivating a user who still has properties, leads or events', async () => {
    const deps = createDeps(undefined, true)
    const useCase = new DeactivateUserUseCase(deps.userRepository, deps.portfolioReader)

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        userId: agent.id,
      }),
    ).rejects.toBeInstanceOf(PortfolioTransferRequiredError)
    expect(deps.portfolioReader.hasPortfolio).toHaveBeenCalledWith('tenant-1', agent.id)
    expect(deps.userRepository.deactivate).not.toHaveBeenCalled()
  })
})
