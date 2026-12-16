import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PasswordRecoveryConfirmation } from '../../components/PasswordRecoveryConfirmation'

describe('PasswordRecoveryConfirmation', () => {
  it('shows the password reset confirmation and the way back to login', () => {
    render(<PasswordRecoveryConfirmation />)

    expect(screen.getByRole('heading', { name: 'Senha redefinida!' })).toBeInTheDocument()
    expect(
      screen.getByText('Sua senha foi alterada com sucesso. Você já pode entrar com a nova senha.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao login' })).toHaveAttribute('href', '/login')
  })
})
