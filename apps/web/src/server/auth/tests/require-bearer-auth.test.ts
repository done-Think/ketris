import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

import { UnauthorizedError } from '@server/shared/errors'

import type { TokenService } from '../application/ports/token-service.port'
import { requireBearerAuth } from '../require-bearer-auth'

function buildRequest(
  headers?: Record<string, string>,
  { method = 'GET', path = '/api/auth/users' } = {},
): NextRequest {
  return new NextRequest(`http://localhost${path}`, { headers, method })
}

function trialTokens(role: string, tenantTrialExpired: boolean): TokenService {
  return {
    sign: vi.fn(),
    verify: vi
      .fn()
      .mockResolvedValue({ sub: 'user-1', tenantId: 'tenant-1', role, tenantTrialExpired }),
  }
}

function overdueTokens(role: string): TokenService {
  return {
    sign: vi.fn(),
    verify: vi
      .fn()
      .mockResolvedValue({ sub: 'user-1', tenantId: 'tenant-1', role, tenantSuspended: true }),
  }
}

const bearer = { authorization: 'Bearer token-valido' }

describe('requireBearerAuth', () => {
  it('throws UnauthorizedError when there is no Authorization header', async () => {
    const tokenService: TokenService = { sign: vi.fn(), verify: vi.fn() }

    await expect(requireBearerAuth(buildRequest(), tokenService)).rejects.toThrow(UnauthorizedError)
    expect(tokenService.verify).not.toHaveBeenCalled()
  })

  it('throws UnauthorizedError when the header is not Bearer', async () => {
    const tokenService: TokenService = { sign: vi.fn(), verify: vi.fn() }

    await expect(
      requireBearerAuth(buildRequest({ authorization: 'Basic abc123' }), tokenService),
    ).rejects.toThrow(UnauthorizedError)
    expect(tokenService.verify).not.toHaveBeenCalled()
  })

  it('throws UnauthorizedError when the token is invalid/expired', async () => {
    const tokenService: TokenService = {
      sign: vi.fn(),
      verify: vi.fn().mockRejectedValue(new UnauthorizedError()),
    }

    await expect(
      requireBearerAuth(buildRequest({ authorization: 'Bearer token-invalido' }), tokenService),
    ).rejects.toThrow(UnauthorizedError)
  })

  it('returns the payload when the token is valid', async () => {
    const payload = { sub: 'user-1', tenantId: 'tenant-1', role: 'OWNER' }
    const tokenService: TokenService = {
      sign: vi.fn(),
      verify: vi.fn().mockResolvedValue(payload),
    }

    const result = await requireBearerAuth(
      buildRequest({ authorization: 'Bearer token-valido' }),
      tokenService,
    )

    expect(result).toEqual(payload)
    expect(tokenService.verify).toHaveBeenCalledWith('token-valido')
  })
  it('propagates infrastructure errors so the BFF can return 500 without ending the session', async () => {
    const error = new Error('database unavailable')
    const tokens: TokenService = { sign: vi.fn(), verify: vi.fn().mockRejectedValue(error) }
    await expect(
      requireBearerAuth(buildRequest({ authorization: 'Bearer valid-signature' }), tokens),
    ).rejects.toBe(error)
  })

  it.each(['OWNER', 'AGENT'])(
    'refuses a change from a %s of an account whose trial ended',
    async (role) => {
      await expect(
        requireBearerAuth(
          buildRequest(bearer, { method: 'POST', path: '/api/crm/contacts' }),
          trialTokens(role, true),
        ),
      ).rejects.toMatchObject({ status: 409, code: 'TRIAL_EXPIRED' })
    },
  )

  it.each([
    ['pt-BR', 'O teste grátis terminou. Ative o plano para continuar.'],
    ['en-US', 'The free trial has ended. Activate the plan to continue.'],
    ['es-ES', 'La prueba gratuita ha terminado. Activa el plan para continuar.'],
  ])('explains the ended trial in %s', async (locale, message) => {
    await expect(
      requireBearerAuth(
        buildRequest(
          { ...bearer, 'accept-language': locale },
          { method: 'POST', path: '/api/crm/contacts' },
        ),
        trialTokens('OWNER', true),
      ),
    ).rejects.toMatchObject({ code: 'TRIAL_EXPIRED', message })
  })

  it('lets the owner of an ended trial read data and activate the plan', async () => {
    const tokens = trialTokens('OWNER', true)

    await expect(
      requireBearerAuth(buildRequest(bearer, { path: '/api/properties' }), tokens),
    ).resolves.toMatchObject({ sub: 'user-1' })
    await expect(
      requireBearerAuth(
        buildRequest(bearer, { method: 'POST', path: '/api/tenants/current/subscription' }),
        tokens,
      ),
    ).resolves.toMatchObject({ sub: 'user-1' })
  })

  it('refuses reading a blocked screen after the trial ended', async () => {
    await expect(
      requireBearerAuth(
        buildRequest(bearer, { path: '/api/face_check/sessions' }),
        trialTokens('AGENT', true),
      ),
    ).rejects.toMatchObject({ code: 'TRIAL_EXPIRED' })
  })

  it.each([
    ['RENTER', true],
    ['PROPERTY_OWNER', true],
    ['OWNER', false],
  ])('lets a %s change data when the trial ended is %s', async (role, expired) => {
    await expect(
      requireBearerAuth(
        buildRequest(bearer, { method: 'POST', path: '/api/maintenance/tickets' }),
        trialTokens(role, expired),
      ),
    ).resolves.toMatchObject({ role })
  })

  it('refuses even reads of an overdue owner with SUBSCRIPTION_OVERDUE', async () => {
    await expect(
      requireBearerAuth(buildRequest(bearer, { path: '/api/properties' }), overdueTokens('OWNER')),
    ).rejects.toMatchObject({ status: 409, code: 'SUBSCRIPTION_OVERDUE' })
  })

  it('lets an overdue owner reach the subscription routes', async () => {
    await expect(
      requireBearerAuth(
        buildRequest(bearer, { method: 'POST', path: '/api/tenants/current/subscription' }),
        overdueTokens('OWNER'),
      ),
    ).resolves.toMatchObject({ role: 'OWNER' })
  })

  it('answers in the language of the request', async () => {
    await expect(
      requireBearerAuth(
        buildRequest({ ...bearer, 'accept-language': 'en-US' }, { path: '/api/properties' }),
        overdueTokens('AGENT'),
      ),
    ).rejects.toMatchObject({
      message: 'The account payment is overdue. Pay the overdue amount to continue.',
    })
  })

  it.each(['RENTER', 'PROPERTY_OWNER'])(
    'never restricts %s users of an overdue account',
    async (role) => {
      await expect(
        requireBearerAuth(
          buildRequest(bearer, { method: 'POST', path: '/api/maintenance/tickets' }),
          overdueTokens(role),
        ),
      ).resolves.toMatchObject({ role })
    },
  )

  it('lets an overdue user save the own profile but not another user', async () => {
    await expect(
      requireBearerAuth(
        buildRequest(bearer, { method: 'PATCH', path: '/api/auth/users/user-1' }),
        overdueTokens('OWNER'),
      ),
    ).resolves.toMatchObject({ sub: 'user-1' })
    await expect(
      requireBearerAuth(
        buildRequest(bearer, { method: 'PATCH', path: '/api/auth/users/user-2' }),
        overdueTokens('OWNER'),
      ),
    ).rejects.toMatchObject({ code: 'SUBSCRIPTION_OVERDUE' })
  })
})
