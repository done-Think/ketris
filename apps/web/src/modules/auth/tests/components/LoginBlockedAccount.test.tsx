import { render, screen, waitFor } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LoginBlockedAccount } from '../../components/LoginBlockedAccount'
import { authService } from '../../services/auth-service'
import { AuthQueryTestProvider } from '../fixtures/auth-query-provider'

vi.mock('../../services/auth-service', () => ({
  authService: { sendBlockedAccountMessage: vi.fn() },
}))

function apiError(code: string) {
  return Object.assign(new Error('request failed'), {
    isAxiosError: true,
    response: { data: { error: { code, message: 'Server text must not reach the interface' } } },
  })
}

function renderBlocked(onBack = vi.fn()) {
  render(
    <AuthQueryTestProvider>
      <LoginBlockedAccount contactToken="contact-token" onBack={onBack} />
    </AuthQueryTestProvider>,
  )
  return { onBack }
}

async function openForm() {
  const user = setupUser()
  await user.click(screen.getByRole('button', { name: 'Falar com a equipe' }))
  return user
}

async function sendMessage(subject = 'Quero entender', message = 'Por que a conta foi bloqueada?') {
  const user = await openForm()
  await user.type(screen.getByLabelText('Assunto'), subject)
  await user.type(screen.getByLabelText('Mensagem'), message)
  await user.click(screen.getByRole('button', { name: 'Enviar' }))
  return user
}

describe('LoginBlockedAccount', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authService.sendBlockedAccountMessage).mockResolvedValue({ sent: true })
  })

  it('shows the blocked notice instead of the login form', async () => {
    const { onBack } = renderBlocked()

    expect(screen.getByRole('heading', { name: 'Esta conta está bloqueada' })).toBeInTheDocument()
    expect(screen.getByText(/foi bloqueado pela equipe do Ketris/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument()

    await setupUser().click(screen.getByRole('button', { name: 'Voltar ao login' }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('opens the subject and message fields on Falar com a equipe', async () => {
    renderBlocked()

    expect(screen.queryByLabelText('Assunto')).not.toBeInTheDocument()
    await openForm()

    expect(screen.getByLabelText('Assunto')).toBeInTheDocument()
    expect(screen.getByLabelText('Mensagem')).toBeInTheDocument()
  })

  it('confirms the message without promising a deadline', async () => {
    renderBlocked()
    await sendMessage()

    expect(
      await screen.findByText(
        'Mensagem enviada. Assim que a equipe responder, você receberá a resposta no seu e-mail cadastrado.',
      ),
    ).toBeInTheDocument()
    expect(authService.sendBlockedAccountMessage).toHaveBeenCalledWith({
      contactToken: 'contact-token',
      subject: 'Quero entender',
      message: 'Por que a conta foi bloqueada?',
    })
    expect(screen.queryByRole('button', { name: 'Enviar' })).not.toBeInTheDocument()
  })

  it('tells the person to try again tomorrow after the daily limit', async () => {
    vi.mocked(authService.sendBlockedAccountMessage).mockRejectedValue(
      apiError('BLOCKED_CONTACT_LIMIT_REACHED'),
    )
    renderBlocked()
    await sendMessage()

    expect(
      await screen.findByText('Você já enviou uma mensagem hoje. Tente de novo amanhã.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Server text/)).not.toBeInTheDocument()
  })

  it('sends the person back to the login when the contact token expired', async () => {
    vi.mocked(authService.sendBlockedAccountMessage).mockRejectedValue(
      apiError('BLOCKED_CONTACT_TOKEN_INVALID'),
    )
    const { onBack } = renderBlocked()
    const user = await sendMessage()

    expect(
      await screen.findByText(
        'Sua sessão de contato expirou. Entre de novo para escrever para a equipe.',
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Voltar ao login' }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('validates the subject and message lengths', async () => {
    renderBlocked()
    const user = await openForm()
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    await waitFor(() => expect(screen.getAllByText(/obrigatório|Preencha/i).length).toBe(2))
    expect(authService.sendBlockedAccountMessage).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Assunto'), 'a'.repeat(121))
    await user.type(screen.getByLabelText('Mensagem'), 'Oi')
    await user.click(screen.getByRole('button', { name: 'Enviar' }))

    expect(await screen.findByText(/120/)).toBeInTheDocument()
    expect(authService.sendBlockedAccountMessage).not.toHaveBeenCalled()
  })
})
