import { describe, expect, it, vi } from 'vitest'

import { ValidateAccessTokenUseCase } from '../../../application/use-cases/validate-access-token.use-case'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import type { TokenService } from '../../../application/ports/token-service.port'
import type { User } from '../../../domain/user.entity'

const user: User = {
  id: 'user-1',
  tenantId: 'tenant-1',
  name: 'Ana',
  email: 'ana@example.test',
  passwordHash: 'hash',
  role: 'AGENT',
  active: true,
  membershipApprovedAt: new Date(),
  tenantStatus: 'ACTIVE',
  tenantAccessUntil: new Date('2026-12-31T00:00:00.000Z'),
  emailVerifiedAt: new Date(),
  sessionVersion: 2,
}
const payload = { sub: user.id, tenantId: user.tenantId, role: user.role, sessionVersion: 2 }

const now = new Date('2026-12-21T15:00:00.000Z')

function buildUseCase(currentUser: User | null, claims = payload) {
  const users = { findById: vi.fn().mockResolvedValue(currentUser) } as unknown as UserRepository
  const tokens: TokenService = { sign: vi.fn(), verify: vi.fn().mockResolvedValue(claims) }
  return new ValidateAccessTokenUseCase(tokens, users, () => now)
}

describe('ValidateAccessTokenUseCase', () => {
  it.each(['ACTIVE', 'TRIAL', 'SUSPENDED'] as const)(
    'accepts a current session in tenant %s',
    async (tenantStatus) => {
      await expect(
        buildUseCase({ ...user, tenantStatus }).execute('signed-token'),
      ).resolves.toEqual({
        ...payload,
        tenantTrialExpired: false,
        tenantSuspended: tenantStatus === 'SUSPENDED',
      })
    },
  )

  it.each([
    null,
    { ...user, active: false },
    { ...user, tenantStatus: 'BLOCKED' as const },
    { ...user, tenantStatus: 'CANCELED' as const },
    { ...user, membershipApprovedAt: null },
    { ...user, emailVerifiedAt: null },
    { ...user, tenantId: 'other-tenant' },
    { ...user, role: 'RENTER' as const },
    { ...user, sessionVersion: 3 },
  ])(
    'rejects a session when the current account no longer permits access: %j',
    async (currentUser) => {
      await expect(buildUseCase(currentUser).execute('signed-token')).rejects.toThrow()
    },
  )

  it('keeps a legacy session with version zero valid until its account version changes', async () => {
    const legacyClaims = { ...payload, sessionVersion: 0 }
    await expect(
      buildUseCase({ ...user, sessionVersion: 0 }, legacyClaims).execute('legacy-token'),
    ).resolves.toEqual({ ...legacyClaims, tenantTrialExpired: false, tenantSuspended: false })
    await expect(
      buildUseCase({ ...user, sessionVersion: 1 }, legacyClaims).execute('legacy-token'),
    ).rejects.toThrow()
  })

  it('flags a SUSPENDED tenant as tenantSuspended', async () => {
    const result = await buildUseCase({ ...user, tenantStatus: 'SUSPENDED' }).execute(
      'signed-token',
    )

    expect(result.tenantSuspended).toBe(true)
  })

  it('flags an active tenant whose access expired', async () => {
    const result = await buildUseCase({
      ...user,
      tenantStatus: 'ACTIVE',
      tenantAccessUntil: new Date('2026-12-20T00:00:00.000Z'),
    }).execute('signed-token')

    expect(result.tenantSuspended).toBe(true)
  })

  it('does not flag an exempt active tenant whose access expired', async () => {
    const result = await buildUseCase({
      ...user,
      tenantStatus: 'ACTIVE',
      tenantAccessUntil: null,
      tenantBillingExempt: true,
    }).execute('signed-token')

    expect(result.tenantSuspended).toBe(false)
  })

  it('does not flag an active tenant on the due day', async () => {
    const result = await buildUseCase({
      ...user,
      tenantStatus: 'ACTIVE',
      tenantAccessUntil: new Date('2026-12-21T00:00:00.000Z'),
    }).execute('signed-token')

    expect(result.tenantSuspended).toBe(false)
  })

  it('does not flag an active tenant', async () => {
    const result = await buildUseCase({ ...user, tenantStatus: 'ACTIVE' }).execute('signed-token')

    expect(result.tenantSuspended).toBe(false)
  })

  it('marks the session when the free trial ends exactly now', async () => {
    const result = await buildUseCase({
      ...user,
      tenantStatus: 'TRIAL',
      tenantTrialEndsAt: now,
    }).execute('signed-token')

    expect(result.tenantTrialExpired).toBe(true)
  })

  it('keeps the session unmarked one millisecond before the trial ends', async () => {
    const result = await buildUseCase({
      ...user,
      tenantStatus: 'TRIAL',
      tenantTrialEndsAt: new Date(now.getTime() + 1),
    }).execute('signed-token')

    expect(result.tenantTrialExpired).toBe(false)
  })

  it.each([
    { tenantStatus: 'TRIAL' as const, tenantTrialEndsAt: new Date(0), tenantBillingExempt: true },
    { tenantStatus: 'ACTIVE' as const, tenantTrialEndsAt: new Date(0) },
    { tenantStatus: 'TRIAL' as const, tenantTrialEndsAt: null },
  ])('never marks exempt, active or open-ended accounts: %j', async (tenant) => {
    const result = await buildUseCase({ ...user, ...tenant }).execute('signed-token')

    expect(result.tenantTrialExpired).toBe(false)
  })
})
