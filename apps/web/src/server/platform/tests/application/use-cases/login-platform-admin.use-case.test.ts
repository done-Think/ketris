import { describe, expect, it, vi } from 'vitest'

import type { CodeAttemptLimiter } from '@server/auth/application/ports/code-attempt-limiter.port'
import type { PasswordHasher } from '@server/auth/application/ports/password-hasher.port'

import {
  InvalidPlatformCredentialsError,
  TooManyPlatformLoginAttemptsError,
} from '../../../domain/errors'
import type { PlatformAdmin } from '../../../types/platform-admin'
import type { PlatformAdminRepository } from '../../../application/ports/platform-admin-repository.port'
import type { PlatformRefreshTokenRepository } from '../../../application/ports/platform-refresh-token-repository.port'
import type { PlatformTokenService } from '../../../application/ports/platform-token-service.port'
import { LoginPlatformAdminUseCase } from '../../../application/use-cases/login-platform-admin.use-case'

const admin: PlatformAdmin = {
  id: 'platform-admin-1',
  name: 'Dono Ketris',
  email: 'dono@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'ADMIN',
  active: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  lastAccessAt: null,
}

function createDeps(overrides?: {
  findByEmail?: PlatformAdminRepository['findByEmail']
  compare?: PasswordHasher['compare']
}) {
  const platformAdminRepository: PlatformAdminRepository = {
    findById: vi.fn().mockResolvedValue(admin),
    findByEmail: overrides?.findByEmail ?? vi.fn().mockResolvedValue(admin),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    recordAccess: vi.fn(),
  }
  const passwordHasher: PasswordHasher = {
    compare: overrides?.compare ?? vi.fn().mockResolvedValue(true),
    hash: vi.fn().mockResolvedValue('hash-novo'),
  }
  const tokenService: PlatformTokenService = {
    sign: vi.fn().mockResolvedValue('jwt-fake'),
    verify: vi.fn(),
  }
  const refreshTokenRepository: PlatformRefreshTokenRepository = {
    rotate: vi.fn().mockResolvedValue(true),
    create: vi.fn().mockResolvedValue(undefined),
    findValidByTokenHash: vi.fn(),
    revokeById: vi.fn(),
    revokeAllForPlatformAdmin: vi.fn(),
  }

  const attempts = {
    isBlocked: vi.fn<CodeAttemptLimiter['isBlocked']>().mockResolvedValue(false),
    blockedForSeconds: vi.fn<CodeAttemptLimiter['blockedForSeconds']>().mockResolvedValue(0),
    recordFailure: vi.fn<CodeAttemptLimiter['recordFailure']>().mockResolvedValue(undefined),
  }

  return { platformAdminRepository, passwordHasher, tokenService, refreshTokenRepository, attempts }
}

function buildUseCase(deps: ReturnType<typeof createDeps>): LoginPlatformAdminUseCase {
  return new LoginPlatformAdminUseCase(
    deps.platformAdminRepository,
    deps.passwordHasher,
    deps.tokenService,
    deps.refreshTokenRepository,
    deps.attempts,
  )
}

describe('LoginPlatformAdminUseCase failure budget per account', () => {
  it('refuses a blocked account before reading the admin or comparing the password', async () => {
    const deps = createDeps()
    deps.attempts.blockedForSeconds.mockResolvedValue(1200)

    await expect(
      buildUseCase(deps).execute({ email: ' Dono@Ketris.dev', password: 'senha-correta' }),
    ).rejects.toMatchObject({ constructor: TooManyPlatformLoginAttemptsError, retryAfter: 1200 })

    expect(deps.attempts.blockedForSeconds).toHaveBeenCalledWith(
      'PLATFORM_LOGIN',
      'dono@ketris.dev',
    )
    expect(deps.platformAdminRepository.findByEmail).not.toHaveBeenCalled()
    expect(deps.passwordHasher.compare).not.toHaveBeenCalled()
  })

  it('records wrong passwords and unknown e-mails but not a successful login', async () => {
    const wrong = createDeps({ compare: vi.fn().mockResolvedValue(false) })
    await expect(
      buildUseCase(wrong).execute({ email: admin.email, password: 'x' }),
    ).rejects.toBeInstanceOf(InvalidPlatformCredentialsError)
    expect(wrong.attempts.recordFailure).toHaveBeenCalledWith('PLATFORM_LOGIN', admin.email)

    const unknown = createDeps({ findByEmail: vi.fn().mockResolvedValue(null) })
    await expect(
      buildUseCase(unknown).execute({ email: 'ghost@ketris.dev', password: 'x' }),
    ).rejects.toBeInstanceOf(InvalidPlatformCredentialsError)
    expect(unknown.attempts.recordFailure).toHaveBeenCalledWith(
      'PLATFORM_LOGIN',
      'ghost@ketris.dev',
    )

    const success = createDeps()
    await buildUseCase(success).execute({ email: admin.email, password: 'senha-correta' })
    expect(success.attempts.recordFailure).not.toHaveBeenCalled()
  })
})

describe('LoginPlatformAdminUseCase', () => {
  it('returns the authenticated admin (without senhaHash), access token and refresh token for valid credentials', async () => {
    const deps = createDeps()
    const useCase = buildUseCase(deps)

    const result = await useCase.execute({ email: admin.email, password: 'senha-correta' })

    expect(result.accessToken).toBe('jwt-fake')
    expect(typeof result.refreshToken).toBe('string')
    expect(result.refreshToken.length).toBeGreaterThan(32)
    expect(result.admin).toMatchObject({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      active: admin.active,
      createdAt: admin.createdAt,
    })
    expect(result.admin).not.toHaveProperty('passwordHash')
    expect(deps.platformAdminRepository.recordAccess).toHaveBeenCalledWith(
      admin.id,
      result.admin.lastAccessAt,
    )
    expect(result.admin.lastAccessAt).toBeInstanceOf(Date)
  })

  it('persists the refresh token hash with platformAdminId/expiresAt', async () => {
    const deps = createDeps()
    const useCase = buildUseCase(deps)

    const result = await useCase.execute({ email: admin.email, password: 'senha-correta' })

    const call = vi.mocked(deps.refreshTokenRepository.create).mock.calls[0][0]
    expect(call.platformAdminId).toBe(admin.id)
    expect(call.tokenHash).not.toBe(result.refreshToken)
    expect(call.expiresAt.getTime()).toBeGreaterThan(Date.now())
  })

  it('throws InvalidPlatformCredentialsError when the admin does not exist', async () => {
    const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue(null) })
    const useCase = buildUseCase(deps)

    await expect(
      useCase.execute({ email: 'inexistente@ketris.dev', password: 'x' }),
    ).rejects.toThrow(InvalidPlatformCredentialsError)
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
  })

  it('throws InvalidPlatformCredentialsError when the password does not match', async () => {
    const deps = createDeps({ compare: vi.fn().mockResolvedValue(false) })
    const useCase = buildUseCase(deps)

    await expect(useCase.execute({ email: admin.email, password: 'senha-errada' })).rejects.toThrow(
      InvalidPlatformCredentialsError,
    )
    expect(deps.platformAdminRepository.recordAccess).not.toHaveBeenCalled()
  })

  it('throws InvalidPlatformCredentialsError when the admin is deactivated', async () => {
    const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue({ ...admin, active: false }) })
    const useCase = buildUseCase(deps)

    await expect(
      useCase.execute({ email: admin.email, password: 'senha-correta' }),
    ).rejects.toThrow(InvalidPlatformCredentialsError)
    expect(deps.passwordHasher.compare).not.toHaveBeenCalled()
    expect(deps.platformAdminRepository.recordAccess).not.toHaveBeenCalled()
  })
})
