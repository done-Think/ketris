import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useApiErrorMessage } from '@shared/hooks/use-api-error-message'

function axiosError(status: number, code?: string, headers: Record<string, string> = {}) {
  return {
    isAxiosError: true,
    response: { status, headers, data: code ? { error: { code, message: 'Servidor' } } : {} },
  }
}

describe('useApiErrorMessage', () => {
  it('tells how long to wait when the rate limiter is unavailable (503)', () => {
    const { result } = renderHook(() => useApiErrorMessage())
    const error = axiosError(503, 'API_RATE_LIMIT_UNAVAILABLE', { 'retry-after': '60' })

    expect(result.current(error, 'Falhou.')).toBe(
      'Serviço temporariamente indisponível. Tente novamente em 60 s.',
    )
  })

  it('shows the localized 429 message, with and without Retry-After', () => {
    const { result } = renderHook(() => useApiErrorMessage())

    expect(
      result.current(axiosError(429, 'RATE_LIMIT_EXCEEDED', { 'retry-after': '15' }), 'Falhou.'),
    ).toBe('Muitas requisições em pouco tempo. Tente novamente em 15 s.')
    expect(result.current(axiosError(429, 'RATE_LIMIT_EXCEEDED'), 'Falhou.')).toBe(
      'Muitas requisições em pouco tempo. Aguarde um pouco e tente novamente.',
    )
  })

  it.each([
    [401, 'Sua sessão expirou. Entre novamente para continuar.'],
    [403, 'Você não tem permissão para realizar esta ação.'],
  ])('explains a %i', (status, message) => {
    const { result } = renderHook(() => useApiErrorMessage())

    expect(result.current(axiosError(status), 'Falhou.')).toBe(message)
  })

  it('prefers the module message for the code and otherwise uses the fallback', () => {
    const { result } = renderHook(() => useApiErrorMessage())

    expect(
      result.current(axiosError(403, 'LAST_PLATFORM_ADMIN'), 'Falhou.', {
        LAST_PLATFORM_ADMIN: 'Mantenha um administrador.',
      }),
    ).toBe('Mantenha um administrador.')
    expect(result.current(axiosError(500), 'Falhou.')).toBe('Falhou.')
    expect(result.current(new Error('rede'), 'Falhou.')).toBe('Falhou.')
  })
})
