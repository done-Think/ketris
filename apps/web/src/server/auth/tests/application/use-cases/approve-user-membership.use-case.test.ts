import { describe, expect, it, vi } from 'vitest'

import { PlanLimitReachedError } from '@server/platform/domain/errors'

import type { User } from '../../../domain/user.entity'
import type { MembershipPlanCapacity } from '../../../application/ports/membership-plan-capacity.port'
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

function planCapacity(
  assertCanAddBroker: MembershipPlanCapacity['assertCanAddBroker'] = vi
    .fn()
    .mockResolvedValue(undefined),
): MembershipPlanCapacity {
  return { assertCanAddBroker }
}

describe('ApproveUserMembershipUseCase', () => {
  it('throws ForbiddenError when the actor is not the agency owner', async () => {
    const userRepository = {} as unknown as UserRepository
    const useCase = new ApproveUserMembershipUseCase(userRepository, planCapacity())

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
    const useCase = new ApproveUserMembershipUseCase(userRepository, planCapacity())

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
    const useCase = new ApproveUserMembershipUseCase(userRepository, planCapacity())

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
    const useCase = new ApproveUserMembershipUseCase(userRepository, planCapacity())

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
    const useCase = new ApproveUserMembershipUseCase(userRepository, planCapacity())

    const result = await useCase.execute({
      actorId: 'admin-1',
      actorTenantId: 'tenant-1',
      actorRole: 'OWNER',
      userId: 'agent-1',
    })

    expect(userRepository.approveMembership).not.toHaveBeenCalled()
    expect(result.membershipApprovedAt).not.toBeNull()
  })

  it('does not approve when the agency reached the plan broker limit', async () => {
    const userRepository = {
      findById: vi.fn().mockResolvedValue(buildUser()),
      approveMembership: vi.fn(),
    } as unknown as UserRepository
    const capacity = planCapacity(vi.fn().mockRejectedValue(new PlanLimitReachedError('BROKERS')))

    await expect(
      new ApproveUserMembershipUseCase(userRepository, capacity).execute({
        actorId: 'admin-1',
        actorTenantId: 'tenant-1',
        actorRole: 'OWNER',
        userId: 'agent-1',
      }),
    ).rejects.toMatchObject({ status: 409, code: 'PLAN_LIMIT_REACHED' })
    expect(capacity.assertCanAddBroker).toHaveBeenCalledWith('tenant-1')
    expect(userRepository.approveMembership).not.toHaveBeenCalled()
  })

  it('does not check the plan for someone who does not manage the agency or for an already approved membership', async () => {
    const capacity = planCapacity()
    const approvedTarget = {
      findById: vi.fn().mockResolvedValue(buildUser({ membershipApprovedAt: new Date() })),
    } as unknown as UserRepository
    const input = {
      actorId: 'admin-1',
      actorTenantId: 'tenant-1',
      userId: 'agent-1',
    }

    await expect(
      new ApproveUserMembershipUseCase({} as unknown as UserRepository, capacity).execute({
        ...input,
        actorRole: 'AGENT',
      }),
    ).rejects.toMatchObject({ status: 403 })
    await new ApproveUserMembershipUseCase(approvedTarget, capacity).execute({
      ...input,
      actorRole: 'OWNER',
    })
    expect(capacity.assertCanAddBroker).not.toHaveBeenCalled()
  })
})
