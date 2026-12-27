import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { AgendaVisitReviewInvitationCard } from '../../components/AgendaVisitReviewInvitationCard'
import type { AgendaVisitReviewInvitation } from '../../types/agenda-event'
import { agendaEventFixture } from '../fixtures/agenda-event'

const mocks = vi.hoisted(() => ({
  query: { isPending: false, isError: false, data: null as AgendaVisitReviewInvitation | null },
  enqueueSnackbar: vi.fn(),
}))

vi.mock('../../hooks/use-agenda-visit-review-invitation', () => ({
  useAgendaVisitReviewInvitation: () => mocks.query,
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mocks.enqueueSnackbar }) }))

const token = 'a'.repeat(43)
const invitation = (overrides: Partial<AgendaVisitReviewInvitation> = {}) => ({
  state: 'OPEN' as const,
  maskedEmail: 'l•••@cliente.com',
  phone: '(11) 98888-7777',
  token,
  expiresAt: '2027-01-10T03:00:00.000Z',
  createdAt: '2026-12-10T18:00:00.000Z',
  ...overrides,
})

const visit = agendaEventFixture({ apiKind: 'VISIT', status: 'COMPLETED', participant: 'Lia' })

function renderCard(event = visit) {
  render(
    <ThemeProvider theme={theme}>
      <AgendaVisitReviewInvitationCard event={event} />
    </ThemeProvider>,
  )
}

describe('AgendaVisitReviewInvitationCard', () => {
  beforeEach(() => {
    mocks.query = { isPending: false, isError: false, data: null }
    mocks.enqueueSnackbar.mockReset()
  })

  it('shows to whom the e-mail went, copies the link and opens WhatsApp with the message', async () => {
    mocks.query.data = invitation()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    renderCard()

    expect(screen.getByText('Convite de avaliação')).toBeVisible()
    expect(screen.getByText('Aguardando')).toBeVisible()
    expect(
      screen.getByText('Enviamos o convite para l•••@cliente.com. O link vale até 9 de janeiro.'),
    ).toBeVisible()
    const whatsApp = screen.getByRole('link', { name: 'Enviar pelo WhatsApp' })
    expect(whatsApp).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/wa\.me\/5511988887777\?text=/),
    )
    expect(decodeURIComponent(whatsApp.getAttribute('href') ?? '')).toContain(
      `Olá, Lia! Obrigado pela visita.`,
    )
    expect(decodeURIComponent(whatsApp.getAttribute('href') ?? '')).toContain(
      `/visit-review/${token}`,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))

    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`/pt/visit-review/${token}$`)),
    )
    expect(mocks.enqueueSnackbar).toHaveBeenCalledWith('Link copiado', { variant: 'success' })
  })

  it('without e-mail tells the team to send the link on WhatsApp', () => {
    mocks.query.data = invitation({ maskedEmail: null })

    renderCard()

    expect(screen.getByText(/Sem e-mail cadastrado/)).toBeVisible()
  })

  it('hides the actions after the review and when the invitation is closed', () => {
    mocks.query.data = invitation({ state: 'REVIEWED' })
    renderCard()

    expect(screen.getByText('Avaliado')).toBeVisible()
    expect(screen.getByText(/já avaliou esta visita/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Copiar link' })).not.toBeInTheDocument()
  })

  it('explains why a completed visit has no invitation and stays silent for a no-show', () => {
    renderCard()
    expect(screen.getByText(/Sem convite para esta visita/)).toBeVisible()
  })

  it('renders nothing for a no-show without invitation', () => {
    const { container } = render(
      <ThemeProvider theme={theme}>
        <AgendaVisitReviewInvitationCard event={{ ...visit, status: 'NO_SHOW' }} />
      </ThemeProvider>,
    )

    expect(container).toBeEmptyDOMElement()
  })
})
