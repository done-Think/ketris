import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { PlatformSignInForm } from '../../components/PlatformSignInForm'

const { signIn, getSession, signOut, push, refresh } = vi.hoisted(() => ({
  signIn: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('next-auth/react', () => ({ signIn, getSession, signOut }))
vi.mock('@/i18n/navigation', async () => ({
  ...(await vi.importActual<typeof import('@/i18n/navigation')>('@/i18n/navigation')),
  useRouter: () => ({ push, refresh }),
}))

function renderForm() {
  return render(
    <ThemeProvider theme={theme}>
      <PlatformSignInForm />
    </ThemeProvider>,
  )
}

async function submit(email = 'socia@ketris.dev', password = 'senha-forte-123') {
  const user = setupUser()
  await user.type(screen.getByLabelText('E-mail'), email)
  await user.type(screen.getByLabelText('Senha'), password)
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('PlatformSignInForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('starts empty, without filled credentials', () => {
    renderForm()

    expect(screen.getByLabelText('E-mail')).toHaveValue('')
    expect(screen.getByLabelText('Senha')).toHaveValue('')
    expect(signIn).not.toHaveBeenCalled()
  })

  it('signs in to the platform with a platform admin session', async () => {
    signIn.mockResolvedValue({ ok: true, error: null })
    getSession.mockResolvedValue({ scope: 'platform' })
    renderForm()

    await submit()

    expect(signIn).toHaveBeenCalledWith('platform-credentials', {
      email: 'socia@ketris.dev',
      password: 'senha-forte-123',
      redirect: false,
    })
    expect(push).toHaveBeenCalledWith('/platform')
  })

  it('warns about invalid credentials without navigating', async () => {
    signIn.mockResolvedValue({ ok: false, error: 'CredentialsSignin' })
    renderForm()

    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível entrar. Confira o e-mail e a senha.',
    )
    expect(push).not.toHaveBeenCalled()
  })

  it('warns about too many attempts when the account is blocked, without navigating', async () => {
    signIn.mockResolvedValue({ ok: false, error: 'RATE_LIMIT_EXCEEDED' })
    renderForm()

    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
    )
    expect(push).not.toHaveBeenCalled()
  })

  it('ends and blocks a session that is not a platform session', async () => {
    signIn.mockResolvedValue({ ok: true, error: null })
    getSession.mockResolvedValue({ scope: 'tenant' })
    renderForm()

    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Acesso restrito a administradores da plataforma.',
    )
    expect(signOut).toHaveBeenCalledWith({ redirect: false })
    expect(push).not.toHaveBeenCalled()
  })
})
