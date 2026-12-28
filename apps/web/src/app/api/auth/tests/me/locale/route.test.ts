import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { UnauthorizedError } from '@server/shared/errors'

import { PUT } from '../../../me/locale/route'

const { saveOwnLocale, requireAuth } = vi.hoisted(() => ({
  saveOwnLocale: vi.fn().mockResolvedValue(undefined),
  requireAuth: vi.fn(),
}))

vi.mock('@server/auth/container', () => ({
  authContainer: {
    tokenService: {},
    saveOwnLocaleUseCase: { execute: saveOwnLocale },
  },
}))
vi.mock('@server/auth/require-bearer-auth', () => ({ requireBearerAuth: requireAuth }))

function request(body: unknown) {
  return new NextRequest('http://localhost/api/auth/me/locale', {
    method: 'PUT',
    headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('PUT /api/auth/me/locale', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireAuth.mockResolvedValue({ sub: 'current-user', tenantId: 'tenant-1' })
  })

  it('stores the language of the bearer-authenticated user', async () => {
    const response = await PUT(request({ locale: 'es-ES' }))

    expect(response.status).toBe(204)
    expect(saveOwnLocale).toHaveBeenCalledWith({ userId: 'current-user', locale: 'es-ES' })
  })

  it('rejects a language the app does not support', async () => {
    const response = await PUT(request({ locale: 'fr-FR' }))

    expect(response.status).toBe(400)
    expect(saveOwnLocale).not.toHaveBeenCalled()
  })

  it('does not store a language when bearer authentication fails', async () => {
    requireAuth.mockRejectedValue(new UnauthorizedError())

    const response = await PUT(request({ locale: 'es-ES' }))

    expect(response.status).toBe(401)
    expect(saveOwnLocale).not.toHaveBeenCalled()
  })
})
