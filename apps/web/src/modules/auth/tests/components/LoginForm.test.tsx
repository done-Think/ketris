import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

  it('exibe mensagens de validação quando o formulário está vazio', async () => {
    const user = userEvent.setup()
    render(<LoginForm callbackUrl="/dashboard" />)

    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe seu e-mail')).toBeInTheDocument()
    expect(await screen.findByText('Informe sua senha')).toBeInTheDocument()
    expect(loginMock).not.toHaveBeenCalled()
  })

  it('oculta a opção do Google enquanto a integração com o backend não existe', () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    expect(screen.queryByRole('button', { name: /Google/ })).not.toBeInTheDocument()
  })

  it('envia credenciais normalizadas pelo schema', async () => {
    const user = userEvent.setup()
    render(<LoginForm callbackUrl="/dashboard" />)

    await user.type(screen.getByLabelText('E-mail'), 'ADMIN@KETRIS.DEV')
    await user.type(screen.getByLabelText('Senha'), 'senha-existente')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(loginMock.mock.calls[0]?.[0]).toEqual({
      email: 'admin@ketris.dev',
      password: 'senha-existente',
    })
  })

  it('avisa no primeiro acesso que a conta confirma o e-mail com o código', () => {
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
