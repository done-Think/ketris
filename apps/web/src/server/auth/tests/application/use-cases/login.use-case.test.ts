import { describe, expect, it, vi } from 'vitest'

import {
  AccountDeactivatedError,
  InvalidCredentialsError,
  TooManyLoginAttemptsError,
  MembershipPendingApprovalError,
  TenantAccessBlockedError,
  TenantBlockedError,
} from '../../../domain/errors'
import type { User } from '../../../domain/user.entity'
import type { CodeAttemptLimiter } from '../../../application/ports/code-attempt-limiter.port'
import type { PasswordHasher } from '../../../application/ports/password-hasher.port'
import type { RefreshTokenRepository } from '../../../application/ports/refresh-token-repository.port'
import type { TokenService } from '../../../application/ports/token-service.port'
import type { UserLocaleRepository } from '../../../application/ports/user-locale-repository.port'
import type { UserRepository } from '../../../application/ports/user-repository.port'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import { LoginUseCase } from '../../../application/use-cases/login.use-case'

const user: User = {
  id: 'user-1',
  tenantId: 'tenant-1',
  name: 'Ana Agente',
  email: 'ana@ketris.dev',
  passwordHash: 'hash-fake',
  role: 'AGENT',
  active: true,
  membershipApprovedAt: new Date(),
}

function createDeps(overrides?: {
  findByEmail?: UserRepository['findByEmail']
  compare?: PasswordHasher['compare']
}) {
  const userRepository: UserRepository = {
    findManyByEmail: async (email) => {
      const current = await userRepository.findByEmail(email)
      return current ? [current] : []
    },

    findById: vi.fn().mockResolvedValue(user),
    findByEmail: overrides?.findByEmail ?? vi.fn().mockResolvedValue(user),
    findManyByTenant: vi.fn(),
    create: vi.fn().mockResolvedValue(user),
    update: vi.fn(),
    deactivate: vi.fn(),
    approveMembership: vi.fn(),
  }
  const passwordHasher: PasswordHasher = {
    compare: overrides?.compare ?? vi.fn().mockResolvedValue(true),
    hash: vi.fn().mockResolvedValue('hash-novo'),
  }
  const tokenService: TokenService = {
    sign: vi.fn().mockResolvedValue('jwt-fake'),
    verify: vi.fn(),
  }
  const refreshTokenRepository: RefreshTokenRepository = {
    rotate: vi.fn().mockResolvedValue(true),
    create: vi.fn().mockResolvedValue(undefined),
    findRecentlyRotatedByTokenHash: vi.fn().mockResolvedValue(null),
    findValidByTokenHash: vi.fn(),
    revokeById: vi.fn(),
    revokeAllForUser: vi.fn(),
    findRotatedByTokenHash: vi.fn().mockResolvedValue(null),
    invalidateAccessTokens: vi.fn().mockResolvedValue(undefined),
  }

  const attempts = {
    isBlocked: vi.fn<CodeAttemptLimiter['isBlocked']>().mockResolvedValue(false),
    blockedForSeconds: vi.fn<CodeAttemptLimiter['blockedForSeconds']>().mockResolvedValue(0),
    recordFailure: vi.fn<CodeAttemptLimiter['recordFailure']>().mockResolvedValue(undefined),
  }

  const locales: UserLocaleRepository = { saveLocale: vi.fn().mockResolvedValue(undefined) }
  const failures = { report: vi.fn<FailureReporter['report']>() }

  return {
    userRepository,
    passwordHasher,
    tokenService,
    refreshTokenRepository,
    attempts,
    locales,
    failures,
  }
}

function buildUseCase(deps: ReturnType<typeof createDeps>): LoginUseCase {
  return new LoginUseCase(
    deps.userRepository,
    deps.passwordHasher,
    deps.tokenService,
    deps.refreshTokenRepository,
    deps.attempts,
    deps.locales,
    deps.failures,
  )
}

describe('LoginUseCase failure budget per account', () => {
  it('refuses a blocked account before reading users or comparing the password', async () => {
    const deps = createDeps()
    deps.attempts.blockedForSeconds.mockResolvedValue(1200)
    const findManyByEmail = vi.spyOn(deps.userRepository, 'findManyByEmail')

    await expect(
      buildUseCase(deps).execute({ email: ' Ana@Ketris.dev ', password: 'correct' }),
    ).rejects.toMatchObject({ constructor: TooManyLoginAttemptsError, retryAfter: 1200 })

    expect(deps.attempts.blockedForSeconds).toHaveBeenCalledWith('LOGIN', 'ana@ketris.dev')
    expect(findManyByEmail).not.toHaveBeenCalled()
    expect(deps.passwordHasher.compare).not.toHaveBeenCalled()
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
  })

  it('records a wrong password against the normalized e-mail', async () => {
    const deps = createDeps({ compare: vi.fn().mockResolvedValue(false) })

    await expect(
      buildUseCase(deps).execute({ email: 'ANA@ketris.dev', password: 'wrong' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError)

    expect(deps.attempts.recordFailure).toHaveBeenCalledWith('LOGIN', 'ana@ketris.dev')
  })

  it('records an unknown e-mail like a wrong password', async () => {
    const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue(null) })

    await expect(
      buildUseCase(deps).execute({ email: 'ghost@ketris.dev', password: 'x' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError)

    expect(deps.attempts.recordFailure).toHaveBeenCalledWith('LOGIN', 'ghost@ketris.dev')
  })

  it('does not record a successful login or a tenant selection step', async () => {
    const deps = createDeps()
    await buildUseCase(deps).execute({ email: user.email, password: 'correct' })
    vi.spyOn(deps.userRepository, 'findManyByEmail').mockResolvedValue([
      user,
      { ...user, id: 'user-2', tenantId: 'tenant-2' },
    ])
    await expect(
      buildUseCase(deps).execute({ email: user.email, password: 'correct' }),
    ).rejects.toMatchObject({ code: 'TENANT_SELECTION_REQUIRED' })

    expect(deps.attempts.recordFailure).not.toHaveBeenCalled()
  })
})

describe('LoginUseCase locale', () => {
  it('stores the active app locale of the user at login', async () => {
    const deps = createDeps()

    await buildUseCase(deps).execute({ email: user.email, password: 'correct', locale: 'es-ES' })

    expect(deps.locales.saveLocale).toHaveBeenCalledWith('user-1', 'es-ES')
  })

  it('does not store a locale when the login fails or no locale is given', async () => {
    const failing = createDeps({ compare: vi.fn().mockResolvedValue(false) })
    await expect(
      buildUseCase(failing).execute({ email: user.email, password: 'wrong', locale: 'en-US' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError)
    const withoutLocale = createDeps()
    await buildUseCase(withoutLocale).execute({ email: user.email, password: 'correct' })

    expect(failing.locales.saveLocale).not.toHaveBeenCalled()
    expect(withoutLocale.locales.saveLocale).not.toHaveBeenCalled()
  })

  it('login succeeds when saving the locale fails', async () => {
    const deps = createDeps()
    const failure = new Error('database down')
    vi.mocked(deps.locales.saveLocale).mockRejectedValueOnce(failure)

    const session = await buildUseCase(deps).execute({
      email: user.email,
      password: 'correct',
      locale: 'en-US',
    })

    expect(session.accessToken).toBe('jwt-fake')
    expect(deps.failures.report).toHaveBeenCalledWith({
      module: 'auth',
      operation: 'save_login_locale',
      level: 'warning',
      error: failure,
    })
  })
})

describe('LoginUseCase', () => {
  it('returns only tenants whose accounts match the supplied password and does not issue a session before selection', async () => {
    const deps = createDeps()
    const second = { ...user, id: 'user-2', tenantId: 'tenant-2', tenantName: 'Outra' }
    const unrelated = {
      ...user,
      id: 'user-3',
      tenantId: 'tenant-3',
      passwordHash: 'another-password',
    }
    vi.spyOn(deps.userRepository, 'findManyByEmail').mockResolvedValue([user, second, unrelated])
    vi.mocked(deps.passwordHasher.compare).mockImplementation(
      async (_password, hash) => hash !== 'another-password',
    )
    const promise = buildUseCase(deps).execute({ email: user.email, password: 'correct' })
    await expect(promise).rejects.toMatchObject({
      code: 'TENANT_SELECTION_REQUIRED',
      tenants: [
        { id: user.tenantId, name: user.tenantId, slug: user.tenantId },
        { id: 'tenant-2', name: 'Outra', slug: 'tenant-2' },
      ],
    })
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
    expect(deps.refreshTokenRepository.create).not.toHaveBeenCalled()
  })

  it('issues a session only for the selected account after checking its credentials again', async () => {
    const deps = createDeps()
    const second = { ...user, id: 'user-2', tenantId: 'tenant-2' }
    vi.spyOn(deps.userRepository, 'findManyByEmail').mockResolvedValue([user, second])
    const result = await buildUseCase(deps).execute({
      email: user.email,
      password: 'correct',
      tenantId: 'tenant-2',
    })
    expect(result.user.id).toBe('user-2')
    expect(result.user.tenantId).toBe('tenant-2')
    expect(deps.refreshTokenRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-2', tenantId: 'tenant-2' }),
    )
  })

  it('does not offer tenant selection when only one account matches the password', async () => {
    const deps = createDeps()
    vi.spyOn(deps.userRepository, 'findManyByEmail').mockResolvedValue([
      user,
      { ...user, id: 'other', tenantId: 'other', passwordHash: 'different' },
    ])
    vi.mocked(deps.passwordHasher.compare).mockImplementation(
      async (_password, hash) => hash === user.passwordHash,
    )
    await expect(
      buildUseCase(deps).execute({ email: user.email, password: 'correct' }),
    ).resolves.toMatchObject({ user: { tenantId: user.tenantId } })
  })

  it('rejects a selected tenant outside the accounts matching the supplied password', async () => {
    const deps = createDeps()
    await expect(
      buildUseCase(deps).execute({
        email: user.email,
        password: 'correct',
        tenantId: 'other-tenant',
      }),
    ).rejects.toThrow(InvalidCredentialsError)
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
  })

  it.each([
    ['CANCELED', TenantAccessBlockedError],
    ['BLOCKED', TenantBlockedError],
  ] as const)(
    'does not create a session for a tenant with status %s',
    async (tenantStatus, error) => {
      const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue({ ...user, tenantStatus }) })
      await expect(
        buildUseCase(deps).execute({ email: user.email, password: 'correct' }),
      ).rejects.toThrow(error)
      expect(deps.tokenService.sign).not.toHaveBeenCalled()
    },
  )

  it('creates a session for an overdue (SUSPENDED) tenant', async () => {
    const deps = createDeps({
      findByEmail: vi.fn().mockResolvedValue({ ...user, tenantStatus: 'SUSPENDED' }),
    })
    const result = await buildUseCase(deps).execute({ email: user.email, password: 'correct' })
    expect(result.accessToken).toBe('jwt-fake')
  })

  it('returns the authenticated user (without senhaHash), access token and refresh token for valid credentials', async () => {
    const deps = createDeps()
    const useCase = buildUseCase(deps)

    const result = await useCase.execute({ email: user.email, password: 'senha-correta' })

    expect(result.accessToken).toBe('jwt-fake')
    expect(typeof result.refreshToken).toBe('string')
    expect(result.refreshToken.length).toBeGreaterThan(32)
    expect(result.user).toEqual({
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      avatarUrl: null,
      role: user.role,
      active: user.active,
      membershipApprovedAt: user.membershipApprovedAt,
    })
    expect(result.user).not.toHaveProperty('passwordHash')
    expect(deps.tokenService.sign).toHaveBeenCalledWith(result.user)
  })

  it('persists the refresh token hash (not the plain-text value) with userId/tenantId/expiresAt', async () => {
    const deps = createDeps()
    const useCase = buildUseCase(deps)

    const result = await useCase.execute({ email: user.email, password: 'senha-correta' })

    expect(deps.refreshTokenRepository.create).toHaveBeenCalledTimes(1)
    const call = vi.mocked(deps.refreshTokenRepository.create).mock.calls[0][0]
    expect(call.userId).toBe(user.id)
    expect(call.tenantId).toBe(user.tenantId)
    expect(call.tokenHash).not.toBe(result.refreshToken)
    expect(call.expiresAt.getTime()).toBeGreaterThan(Date.now())
  })

  it('throws InvalidCredentialsError when the user does not exist', async () => {
    const deps = createDeps({ findByEmail: vi.fn().mockResolvedValue(null) })
    const useCase = buildUseCase(deps)

    await expect(
      useCase.execute({ email: 'inexistente@ketris.dev', password: 'x' }),
    ).rejects.toThrow(InvalidCredentialsError)
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
    expect(deps.refreshTokenRepository.create).not.toHaveBeenCalled()
  })

  it('throws InvalidCredentialsError (generic message) when the password does not match', async () => {
    const deps = createDeps({ compare: vi.fn().mockResolvedValue(false) })
    const useCase = buildUseCase(deps)

    await expect(useCase.execute({ email: user.email, password: 'senha-errada' })).rejects.toThrow(
      InvalidCredentialsError,
    )
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
    expect(deps.refreshTokenRepository.create).not.toHaveBeenCalled()
  })

  it('throws AccountDeactivatedError when the user is deactivated (ativo: false), but only after confirming the password', async () => {
    const deps = createDeps({
      findByEmail: vi.fn().mockResolvedValue({ ...user, active: false }),
    })
    const useCase = buildUseCase(deps)

    await expect(useCase.execute({ email: user.email, password: 'senha-correta' })).rejects.toThrow(
      AccountDeactivatedError,
    )
    expect(deps.passwordHasher.compare).toHaveBeenCalled()
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
  })

  it('throws InvalidCredentialsError (not AccountDeactivatedError) when the password is wrong on a deactivated account', async () => {
    const deps = createDeps({
      findByEmail: vi.fn().mockResolvedValue({ ...user, active: false }),
      compare: vi.fn().mockResolvedValue(false),
    })
    const useCase = buildUseCase(deps)

    await expect(useCase.execute({ email: user.email, password: 'senha-errada' })).rejects.toThrow(
      InvalidCredentialsError,
    )
  })

  it('throws MembershipPendingApprovalError when an AGENT has not been approved by the tenant yet', async () => {
    const deps = createDeps({
      findByEmail: vi.fn().mockResolvedValue({ ...user, membershipApprovedAt: null }),
    })
    const useCase = buildUseCase(deps)

    await expect(useCase.execute({ email: user.email, password: 'senha-correta' })).rejects.toThrow(
      MembershipPendingApprovalError,
    )
    expect(deps.tokenService.sign).not.toHaveBeenCalled()
  })

  it('throws InvalidCredentialsError (not MembershipPendingApprovalError) when the password is wrong for a pending AGENT', async () => {
    const deps = createDeps({
      findByEmail: vi.fn().mockResolvedValue({ ...user, membershipApprovedAt: null }),
      compare: vi.fn().mockResolvedValue(false),
    })
    const useCase = buildUseCase(deps)

    await expect(useCase.execute({ email: user.email, password: 'senha-errada' })).rejects.toThrow(
      InvalidCredentialsError,
    )
  })

  it('does not block an OWNER without vinculoAprovadoEm (the check applies only to AGENT)', async () => {
    const deps = createDeps({
      findByEmail: vi
        .fn()
        .mockResolvedValue({ ...user, role: 'OWNER', membershipApprovedAt: null }),
    })
    const useCase = buildUseCase(deps)

    const result = await useCase.execute({ email: user.email, password: 'senha-correta' })

    expect(result.accessToken).toBe('jwt-fake')
  })

  it('does not leak which field (e-mail or password) was wrong: same message in both cases', async () => {
    const semUser = buildUseCase(createDeps({ findByEmail: vi.fn().mockResolvedValue(null) }))
    const wrongPassword = buildUseCase(createDeps({ compare: vi.fn().mockResolvedValue(false) }))

    const capture = async (promise: Promise<unknown>): Promise<Error> => {
      try {
        await promise
        throw new Error('esperava que a promise rejeitasse, mas ela resolveu')
      } catch (error) {
        return error as Error
      }
    }

    const [erro1, erro2] = await Promise.all([
      capture(semUser.execute({ email: 'x@x.com', password: 'x' })),
      capture(wrongPassword.execute({ email: user.email, password: 'x' })),
    ])

    expect(erro1.message).toBe(erro2.message)
  })
})
