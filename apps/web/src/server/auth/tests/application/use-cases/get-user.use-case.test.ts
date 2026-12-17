import { describe, expect, it, vi } from 'vitest'

import { UserNotFoundError } from '../../../domain/errors'
import type { User } from '../../../domain/user.entity'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { GetUserUseCase } from '../../../application/use-cases/get-user.use-case'

const owner: User = {
  id: 'owner-1',
  tenantId: 'tenant-1',
  name: 'Proprietário',
  email: 'owner@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'OWNER',
  active: true,
  membershipApprovedAt: new Date(),
}

function createDeps(findById?: UserRepository['findById']) {
  const userRepository: UserRepository = {
    findManyByEmail: vi.fn(),

    findById: findById ?? vi.fn().mockResolvedValue(owner),
    findByEmail: vi.fn(),
    findManyByTenant: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    approveMembership: vi.fn(),
  }

  return { userRepository }
}

describe('GetUserUseCase', () => {
  it('lets a user read their own profile without management access', async () => {
    const deps = createDeps(vi.fn().mockResolvedValue({ ...owner, role: 'AGENT' }))
    const result = await new GetUserUseCase(deps.userRepository).execute({
      actorId: owner.id,
      actorRole: 'AGENT',
      actorTenantId: owner.tenantId,
      userId: owner.id,
    })
    expect(result.id).toBe(owner.id)
  })

  it('keeps tenant isolation when a user reads their own profile', async () => {
    const deps = createDeps()
    await expect(
      new GetUserUseCase(deps.userRepository).execute({
        actorId: owner.id,
        actorRole: 'AGENT',
        actorTenantId: 'other',
        userId: owner.id,
      }),
    ).rejects.toThrow(UserNotFoundError)
  })

  it('returns the user when they exist in the actor tenant', async () => {
    const deps = createDeps()
    const useCase = new GetUserUseCase(deps.userRepository)

    const result = await useCase.execute({
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      userId: owner.id,
    })

    expect(result.id).toBe(owner.id)
    expect(result).not.toHaveProperty('passwordHash')
  })

  it('throws ForbiddenError when the actor is not the agency owner', async () => {
    const deps = createDeps()
    const useCase = new GetUserUseCase(deps.userRepository)

    await expect(
      useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'AGENT', userId: owner.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('throws UserNotFoundError when the user does not exist', async () => {
    const deps = createDeps(vi.fn().mockResolvedValue(null))
    const useCase = new GetUserUseCase(deps.userRepository)

    await expect(
      useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'OWNER', userId: 'inexistente' }),
    ).rejects.toThrow(UserNotFoundError)
  })

  it('throws UserNotFoundError when the user belongs to another tenant', async () => {
    const deps = createDeps(vi.fn().mockResolvedValue({ ...owner, tenantId: 'tenant-2' }))
    const useCase = new GetUserUseCase(deps.userRepository)

    await expect(
      useCase.execute({ actorTenantId: 'tenant-1', actorRole: 'OWNER', userId: owner.id }),
    ).rejects.toThrow(UserNotFoundError)
  })
})
