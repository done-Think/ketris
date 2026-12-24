// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InvalidBlockedContactTokenError } from '../../domain/errors'
import { JoseBlockedContactTokenService } from '../../infrastructure/jose-blocked-contact-token.service'
import { JosePasswordResetTokenService } from '../../infrastructure/jose-password-reset-token.service'

describe('JoseBlockedContactTokenService', () => {
  const service = new JoseBlockedContactTokenService()

  beforeEach(() => {
    vi.stubEnv('AUTH_TOKEN_SECRET', 'blocked-contact-test-secret-with-enough-length')
    vi.stubEnv('PASSWORD_RESET_TOKEN_SECRET', 'blocked-contact-test-secret-with-enough-length')
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('round-trips the user id', async () => {
    const token = await service.issue('user-1')

    await expect(service.verify(token)).resolves.toEqual({ userId: 'user-1' })
  })

  it('rejects a token with another purpose', async () => {
    const resetToken = await new JosePasswordResetTokenService().issue('user-1', 0)

    await expect(service.verify(resetToken)).rejects.toBeInstanceOf(InvalidBlockedContactTokenError)
  })

  it('rejects an expired token', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00.000Z') })
    const token = await service.issue('user-1')
    vi.setSystemTime(new Date('2026-12-22T12:16:00.000Z'))

    await expect(service.verify(token)).rejects.toMatchObject({
      status: 401,
      code: 'BLOCKED_CONTACT_TOKEN_INVALID',
    })
  })
})
