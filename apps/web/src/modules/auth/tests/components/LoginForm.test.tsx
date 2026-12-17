import { render, screen } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LoginForm } from '../../components/LoginForm'
import { AuthQueryTestProvider } from '../fixtures/auth-query-provider'

const loginMock = vi.hoisted(() => vi.fn())
const loginState = vi.hoisted(() => ({ value: {} }))

vi.mock('../../hooks/use-login', () => ({
  useLogin: () => ({
    error: null,
    login: loginMock,
    ...loginState.value,
  }),
}))

describe('LoginForm', () => {
  beforeEach(() => {
    loginMock.mockReset()
    loginState.value = {}
    loginMock.mockResolvedValue(false)
  })

  it('shows validation messages when the form is empty', async () => {
    const user = setupUser()
    render(<LoginForm callbackUrl="/dashboard" />)

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe seu e-mail')).toBeInTheDocument()
    expect(await screen.findByText('Informe sua senha')).toBeInTheDocument()
    expect(loginMock).not.toHaveBeenCalled()
  })

  it('hides the Google option while the backend integration does not exist', () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    expect(screen.queryByRole('button', { name: /Google/ })).not.toBeInTheDocument()
  })

  it('submits credentials normalized by the schema', async () => {
    const user = setupUser()
    render(<LoginForm callbackUrl="/dashboard" />)

    await user.type(screen.getByLabelText('E-mail'), 'ADMIN@KETRIS.DEV')
    await user.type(screen.getByLabelText('Senha'), 'senha-existente')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(loginMock.mock.calls[0]?.[0]).toEqual({
      email: 'admin@ketris.dev',
      password: 'senha-existente',
    })
  })

  it('warns on first access that the account confirms the e-mail with the code', () => {
    loginState.value = {
      pendingEmailVerification: {
        outcome: 'PENDING_EMAIL_VERIFICATION',
        email: 'proprietaria@ketris.dev',
        tenantId: 't1',
        emailSent: true,
      },
    }
    render(
      <AuthQueryTestProvider>
        <LoginForm callbackUrl="/dashboard" />
      </AuthQueryTestProvider>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Primeiro acesso: para entrar, confirme seu e-mail com o código. Isso também vale para contas criadas pela imobiliária.',
    )
    expect(screen.getByText(/proprietaria@ketris\.dev/)).toBeInTheDocument()
  })
})
