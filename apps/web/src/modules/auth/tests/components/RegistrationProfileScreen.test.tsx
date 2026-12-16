import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RegistrationProfileScreen } from '../../components/RegistrationProfileScreen'

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }))

vi.mock('@/i18n/navigation', async () => {
  const React = await import('react')

  return {
    ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
    useRouter: () => ({ push: pushMock }),
    Link: React.forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement>>(
      function MockLocalizedLink({ href = '', ...props }, ref) {
        return React.createElement('a', { ...props, href, ref })
      },
    ),
  }
})

describe('RegistrationProfileScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    pushMock.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('animates the progress before opening the second step', async () => {
    render(<RegistrationProfileScreen />)

    fireEvent.click(screen.getByRole('radio', { name: 'Corretor' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    })

    expect(screen.getByRole('progressbar', { name: 'Etapa 2 de 3' })).toBeInTheDocument()
    expect(pushMock).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(320)
    })

    expect(pushMock).toHaveBeenCalledWith({
      pathname: '/register/details',
      query: { profile: 'broker' },
    })
  })
})
