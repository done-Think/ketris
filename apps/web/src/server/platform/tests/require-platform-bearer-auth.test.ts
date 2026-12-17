import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

import { UnauthorizedError } from '@server/shared/errors'

import type { PlatformTokenService } from '../application/ports/platform-token-service.port'
import { requirePlatformBearerAuth } from '../require-platform-bearer-auth'

function buildRequest(headers?: Record<string, string>): NextRequest {
  return new NextRequest('http://localhost/api/platform/admins', { headers })
}

describe('requirePlatformBearerAuth', () => {
  it('throws UnauthorizedError when there is no Authorization header', async () => {
    const tokenService: PlatformTokenService = { sign: vi.fn(), verify: vi.fn() }

    await expect(requirePlatformBearerAuth(buildRequest(), tokenService)).rejects.toThrow(
      UnauthorizedError,
    )
    expect(tokenService.verify).not.toHaveBeenCalled()
  })

  it('throws UnauthorizedError when the header is not Bearer', async () => {
    const tokenService: PlatformTokenService = { sign: vi.fn(), verify: vi.fn() }

    await expect(
      requirePlatformBearerAuth(buildRequest({ authorization: 'Basic abc123' }), tokenService),
    ).rejects.toThrow(UnauthorizedError)
    expect(tokenService.verify).not.toHaveBeenCalled()
  })

  it('throws UnauthorizedError when the token is invalid/expired/from another scope', async () => {
    const tokenService: PlatformTokenService = {
      sign: vi.fn(),
      verify: vi.fn().mockRejectedValue(new UnauthorizedError()),
    }

    await expect(
      requirePlatformBearerAuth(
        buildRequest({ authorization: 'Bearer token-invalido' }),
        tokenService,
      ),
    ).rejects.toThrow(UnauthorizedError)
  })

  it('returns the payload when the token is valid', async () => {
    const payload = { sub: 'platform-admin-1', scope: 'platform' as const }
    const tokenService: PlatformTokenService = {
      sign: vi.fn(),
      verify: vi.fn().mockResolvedValue(payload),
    }

    const result = await requirePlatformBearerAuth(
      buildRequest({ authorization: 'Bearer token-valido' }),
      tokenService,
    )

    expect(result).toEqual(payload)
    expect(tokenService.verify).toHaveBeenCalledWith('token-valido')
  })
  it('propagates infrastructure errors so the BFF can return 500 without ending the session', async () => {
    const error = new Error('database unavailable')
    const tokens: PlatformTokenService = { sign: vi.fn(), verify: vi.fn().mockRejectedValue(error) }
    await expect(
      requirePlatformBearerAuth(buildRequest({ authorization: 'Bearer valid-signature' }), tokens),
    ).rejects.toBe(error)
  })
})
