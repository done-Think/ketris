import { ThemeProvider } from '@mui/material'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { RecordAgendaEventOutcomeDialog } from '../../components/RecordAgendaEventOutcomeDialog'
import type { AgendaEvent } from '../../types/agenda-event'
import { agendaEventFixture } from '../fixtures/agenda-event'

function renderDialog(event: AgendaEvent, isPending = false) {
  const onConfirm = vi.fn()
  const onClose = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <RecordAgendaEventOutcomeDialog
        open
        isPending={isPending}
        event={event}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    </ThemeProvider>,
  )
  return { onConfirm, onClose }
}

describe('RecordAgendaEventOutcomeDialog', () => {
  it('asks for the client interest only for a completed visit', async () => {
    const { onConfirm } = renderDialog(agendaEventFixture({ apiKind: 'VISIT', title: 'Visita' }))

    expect(screen.getByText('Como foi “Visita”?')).toBeVisible()
    expect(screen.getByText('Interesse do cliente')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Cliente não compareceu' }))
    expect(screen.queryByText('Interesse do cliente')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Salvar resultado' }))
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        { outcome: 'NO_SHOW', visitInterest: null, notes: '', email: '' },
        expect.anything(),
      ),
    )
  })

  it('does not offer client absence for an internal event', () => {
    renderDialog(agendaEventFixture({ internal: true, apiKind: 'MEETING' }))

    expect(screen.getByRole('button', { name: 'Realizado' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Cliente não compareceu' })).not.toBeInTheDocument()
    expect(screen.queryByText('Interesse do cliente')).not.toBeInTheDocument()
  })

  it('opens the correction with the outcome already recorded', () => {
    renderDialog(
      agendaEventFixture({
        apiKind: 'VISIT',
        status: 'COMPLETED',
        visitInterest: 'HIGH',
        outcomeNotes: 'Quer proposta.',
      }),
    )

    expect(screen.getByRole('button', { name: 'Realizado' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Alto' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Anotações (opcional)')).toHaveValue('Quer proposta.')
  })

  it('locks the fields while saving', () => {
    const { onClose } = renderDialog(agendaEventFixture({ apiKind: 'MEETING' }), true)

    expect(screen.getByRole('button', { name: 'Realizado' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('asks for the client e-mail only when the visit was completed and validates it', async () => {
    const { onConfirm } = renderDialog(
      agendaEventFixture({ apiKind: 'VISIT', title: 'Visita', email: 'antigo@cliente.com' }),
    )
    const email = screen.getByLabelText('E-mail do cliente (opcional)')

    expect(email).toHaveValue('antigo@cliente.com')
    await userEvent.clear(email)
    await userEvent.type(email, 'sem-arroba')
    await userEvent.click(screen.getByRole('button', { name: 'Médio' }))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar resultado' }))

    expect(await screen.findByText('Informe um e-mail válido')).toBeVisible()
    expect(onConfirm).not.toHaveBeenCalled()

    await userEvent.clear(email)
    await userEvent.type(email, 'lia@cliente.com')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar resultado' }))
    await waitFor(() =>
      expect(onConfirm).toHaveBeenCalledWith(
        expect.objectContaining({ outcome: 'COMPLETED', email: 'lia@cliente.com' }),
        expect.anything(),
      ),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Cliente não compareceu' }))
    expect(screen.queryByLabelText('E-mail do cliente (opcional)')).not.toBeInTheDocument()
  })

  it('does not ask for an e-mail in an internal visit', () => {
    renderDialog(agendaEventFixture({ apiKind: 'VISIT', internal: true }))

    expect(screen.queryByLabelText('E-mail do cliente (opcional)')).not.toBeInTheDocument()
  })
})
