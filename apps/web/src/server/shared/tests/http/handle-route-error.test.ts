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
  it('reports a mapped 5xx error with a summary of its cause and keeps the cause out of the response', async () => {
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
    const reported = captureException.mock.calls[0][0]
    expect(reported).toMatchObject({
      name: 'AppError',
      message: 'Serviço indisponível.',
      code: 'STORAGE_UNAVAILABLE',
    })
    expect(reported.cause).toMatchObject({ name: 'AccessDenied', message: 'none' })
  })

  it('sends only the name and code of each cause, never its message or stack', () => {
    const root = Object.assign(new Error('GetObject private-bucket/contracts/cpf-123.pdf'), {
      name: 'NoSuchKey',
      $metadata: { httpStatusCode: 404 },
    })
    const wrapper = Object.assign(new Error('s3:GetObject on private-bucket', { cause: root }), {
      name: 'S3ServiceException',
      Code: 'AccessDenied',
    })

    handleRouteError(
      new AppError('Serviço indisponível.', {
        status: 503,
        code: 'STORAGE_UNAVAILABLE',
        cause: wrapper,
      }),
    )

    const reported = captureException.mock.calls[0][0]
    expect(reported.cause).toMatchObject({ name: 'S3ServiceException', message: 'AccessDenied' })
    expect(reported.cause.cause).toMatchObject({ name: 'NoSuchKey', message: '404' })
    const sent = [reported.cause, reported.cause.cause]
      .map((cause: Error) => `${cause.message} ${cause.stack}`)
      .join(' ')
    expect(sent).not.toMatch(/private-bucket|cpf-123|s3:GetObject/)
  })

  it('summarizes a cause that is not an Error without its content', () => {
    handleRouteError(
      new AppError('Falhou.', {
        status: 500,
        code: 'STORAGE_UNAVAILABLE',
        cause: { email: 'ana@ketris.dev' },
      }),
    )

    const reported = captureException.mock.calls[0][0]
    expect(reported.cause).toMatchObject({ name: 'UnknownError', message: 'none' })
    expect(JSON.stringify(reported.cause)).not.toContain('ana@ketris.dev')
  })

  it.each([500, 502, 503])('reports a mapped %i error', (status) => {
    handleRouteError(new AppError('Falhou.', { status, code: 'STORAGE_UNAVAILABLE' }))

    expect(captureException).toHaveBeenCalledTimes(1)
  })

  it.each([400, 401, 403, 404, 409, 422, 429, 499])(
    'does not report a mapped %i error',
    (status) => {
      const response = handleRouteError(new AppError('Recusado.', { status, code: 'FORBIDDEN' }))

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

  it('does not print the message or payload of an unmapped error to the console', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const error = Object.assign(
      new Error('login failed for maria@example.com cpf 123.456.789-09'),
      {
        input: { password: 'S3nha-secreta' },
      },
    )

    handleRouteError(error)

    const printed = JSON.stringify(log.mock.calls)
    for (const secret of ['maria@example.com', '123.456.789-09', 'S3nha-secreta'])
      expect(printed).not.toContain(secret)
    expect(printed).toContain('Error')
  })
})
