import { describe, expect, it, vi } from 'vitest'

import type { User } from '../../../domain/user.entity'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import { ApproveUserMembershipUseCase } from '../../../application/use-cases/approve-user-membership.use-case'

function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: 'agent-1',
    tenantId: 'tenant-1',
    name: 'Corretor Pendente',
    email: 'corretor@ketris.dev',
    passwordHash: 'hash',
    role: 'AGENT',
    active: true,
    membershipApprovedAt: null,
    ...overrides,
  }
}

describe('ApproveUserMembershipUseCase', () => {
  it('throws ForbiddenError when the actor is not the agency owner', async () => {
    const userRepository = {} as unknown as UserRepository
    const useCase = new ApproveUserMembershipUseCase(userRepository)

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: 't1',
        actorRole: 'AGENT',
        userId: 'agent-1',
      }),
    ).rejects.toThrow('Apenas a gestão da imobiliária pode aprovar vínculos.')
  })

  it('throws UserNotFoundError when the target does not exist', async () => {
    const userRepository = {
      findById: vi.fn().mockResolvedValue(null),
    } as unknown as UserRepository
    const useCase = new ApproveUserMembershipUseCase(userRepository)

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: 't1',
        actorRole: 'OWNER',
        userId: 'inexistente',
      }),
    ).rejects.toThrow('Usuário não encontrado.')
  })

  it('throws UserNotFoundError (opaque) when the target belongs to another tenant', async () => {
    const userRepository = {
      findById: vi.fn().mockResolvedValue(buildUser({ tenantId: 'tenant-2' })),
    } as unknown as UserRepository
    const useCase = new ApproveUserMembershipUseCase(userRepository)

    await expect(
      useCase.execute({
        actorId: 'admin-1',
        actorTenantId: 't1',
        actorRole: 'OWNER',
        userId: 'agent-1',
      }),
    ).rejects.toThrow('Usuário não encontrado.')
  })

  it('approves the pending membership', async () => {
    const approved = buildUser({ membershipApprovedAt: new Date() })
    const userRepository = {
      findById: vi.fn().mockResolvedValue(buildUser()),
      approveMembership: vi.fn().mockResolvedValue(approved),
    } as unknown as UserRepository
    const useCase = new ApproveUserMembershipUseCase(userRepository)

    const result = await useCase.execute({
      actorId: 'admin-1',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      userId: 'agent-1',
    })

    expect(userRepository.approveMembership).toHaveBeenCalledWith('agent-1', 'tenant-1', {
      kind: 'USER',
      id: 'admin-1',
    })
    expect(result.membershipApprovedAt).not.toBeNull()
  })

  it('is idempotent: approving again neither calls the repository nor throws', async () => {
    const userRepository = {
      findById: vi.fn().mockResolvedValue(buildUser({ membershipApprovedAt: new Date() })),
      approveMembership: vi.fn(),
    } as unknown as UserRepository
    const useCase = new ApproveUserMembershipUseCase(userRepository)

    const result = await useCase.execute({
      actorId: 'admin-1',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      userId: 'agent-1',
    })

    expect(userRepository.approveMembership).not.toHaveBeenCalled()
    expect(result.membershipApprovedAt).not.toBeNull()
  })
})
