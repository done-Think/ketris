import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { EmailChangeDialog } from '../../components/EmailChangeDialog'
import { userService } from '../../services/user-service'
import { AuthQueryTestProvider } from '../fixtures/auth-query-provider'

vi.mock('next-auth/react', () => ({ signOut: vi.fn() }))
vi.mock('../../services/user-service', () => ({
  userService: { requestEmailChange: vi.fn(), confirmEmailChange: vi.fn() },
}))

function renderDialog() {
  render(
    <ThemeProvider theme={theme}>
      <AuthQueryTestProvider>
        <EmailChangeDialog onClose={vi.fn()} />
      </AuthQueryTestProvider>
    </ThemeProvider>,
  )
}

function sendCode() {
  fireEvent.change(screen.getByLabelText('Novo e-mail'), {
    target: { value: 'novo@example.test' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }))
}

describe('EmailChangeDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('explains a failed delivery and lets the user send the code again', async () => {
    vi.mocked(userService.requestEmailChange)
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 502, data: { error: { code: 'EMAIL_DELIVERY_FAILED' } } },
      })
      .mockResolvedValueOnce(undefined)
    renderDialog()

    sendCode()

    expect(
      await screen.findByText(
        'Não foi possível enviar o código de confirmação. Aguarde 1 minuto e solicite um novo envio.',
      ),
    ).toBeInTheDocument()

    sendCode()

    expect(
      await screen.findByText(
        'Enviamos um código para novo@example.test. Ele é válido por 10 minutos.',
      ),
    ).toBeInTheDocument()
    expect(userService.requestEmailChange).toHaveBeenCalledTimes(2)
  })
})
