import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '@server/shared/errors'

import { handleRouteError } from '../../http/handle-route-error'

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException }))

afterEach(() => {
  captureException.mockReset()
  vi.restoreAllMocks()
})

describe('handleRouteError reporting', () => {
  it('reports a mapped 5xx error with its original cause and keeps the cause out of the response', async () => {
    const cause = Object.assign(new Error('AccessDenied: s3:GetObject on private-bucket'), {
      name: 'AccessDenied',
    })
    const error = new AppError('Serviço indisponível.', {
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      cause,
    })

    const response = handleRouteError(error)

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: { code: 'STORAGE_UNAVAILABLE', message: 'Serviço indisponível.' },
    })
    expect(captureException).toHaveBeenCalledTimes(1)
    expect(captureException).toHaveBeenCalledWith(error)
    expect(captureException.mock.calls[0][0].cause).toBe(cause)
  })

  it.each([500, 502, 503])('reports a mapped %i error', (status) => {
    handleRouteError(new AppError('Falhou.', { status, code: 'FAILED' }))

    expect(captureException).toHaveBeenCalledTimes(1)
  })

  it.each([400, 401, 403, 404, 409, 422, 429, 499])(
    'does not report a mapped %i error',
    (status) => {
      const response = handleRouteError(new AppError('Recusado.', { status, code: 'REFUSED' }))

      expect(response.status).toBe(status)
      expect(captureException).not.toHaveBeenCalled()
    },
  )

  it('still reports an unmapped error once as a 500', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = new Error('unexpected')

    const response = handleRouteError(error)

    expect(response.status).toBe(500)
    expect(captureException).toHaveBeenCalledTimes(1)
    expect(captureException).toHaveBeenCalledWith(error)
  })
})
