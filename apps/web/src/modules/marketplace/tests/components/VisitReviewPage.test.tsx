import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { VisitReviewPage } from '../../components/visit-review/VisitReviewPage'
import type { InvitationReview } from '../../types/visit-review'

const mocks = vi.hoisted(() => ({
  query: { isPending: false, data: undefined as InvitationReview | undefined },
  mutate: vi.fn(),
  reset: vi.fn(),
  mutation: { isPending: false, error: null as unknown },
}))

vi.mock('../../hooks/use-visit-review', () => ({
  useVisitReview: () => mocks.query,
  useSaveVisitReview: () => ({ ...mocks.mutation, mutate: mocks.mutate, reset: mocks.reset }),
}))
vi.mock('../../components/MarketplaceHeader', () => ({ MarketplaceHeader: () => null }))
vi.mock('@shared/components/layout', () => ({ SiteFooter: () => null }))
vi.mock('../../hooks/use-marketplace-navigation', () => ({
  useMarketplaceNavigation: () => ({ footerColumns: [], legalLinks: [] }),
}))

function invitation(overrides: Partial<InvitationReview> = {}): InvitationReview {
  return {
    state: 'OPEN',
    recipientName: 'Lia Souza',
    propertyLabel: 'Apto 12 - Rua das Flores',
    visitAt: '2026-12-10T13:00:00.000Z',
    reviewableUntil: '2027-01-10T03:00:00.000Z',
    editableUntil: null,
    canEdit: false,
    criteria: { broker: ['SERVICE'], agency: ['SERVICE'] },
    broker: { name: 'Rafael Lima', reviewScores: null },
    agency: { name: 'Morada Prime', reviewScores: null },
    comment: null,
    commentPublic: true,
    moderationStatus: null,
    ...overrides,
  }
}

function renderPage(initialScore: number | null = null) {
  render(
    <ThemeProvider theme={theme}>
      <VisitReviewPage token={'a'.repeat(43)} initialScore={initialScore} />
    </ThemeProvider>,
  )
}

describe('VisitReviewPage', () => {
  beforeEach(() => {
    mocks.query = { isPending: false, data: invitation() }
    mocks.mutation = { isPending: false, error: null }
    mocks.mutate.mockReset()
  })

  it('opens with the broker score chosen in the e-mail and sends both scores', async () => {
    renderPage(4)

    expect(screen.getByRole('heading', { name: 'Como foi a sua visita?' })).toBeVisible()
    expect(screen.getByText('Rafael Lima')).toBeVisible()
    expect(screen.getByText('Morada Prime')).toBeVisible()
    expect(screen.getByText('Bom')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação' }))
    expect(await screen.findByText('Escolha de 1 a 5 estrelas')).toBeVisible()
    expect(mocks.mutate).not.toHaveBeenCalled()

    const agencyStars = within(screen.getByRole('radiogroup', { name: 'Morada Prime' }))
    fireEvent.click(agencyStars.getByRole('radio', { name: '5 estrelas' }))
    expect(screen.getByText('Excelente')).toBeVisible()
    await userEvent.type(screen.getByLabelText('Quer contar mais? (opcional)'), '  Pontual  ')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação' }))

    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled())
    expect(mocks.mutate).toHaveBeenCalledWith(
      {
        mode: 'create',
        payload: {
          broker: [{ criterion: 'SERVICE', score: 4 }],
          agency: [{ criterion: 'SERVICE', score: 5 }],
          comment: 'Pontual',
        },
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    )
  })

  it('thanks after the review and lets the client change it within the deadline', async () => {
    mocks.query.data = invitation({
      state: 'REVIEWED',
      canEdit: true,
      editableUntil: '2026-12-19T03:00:00.000Z',
      broker: { name: 'Rafael Lima', reviewScores: [{ criterion: 'SERVICE', score: 5 }] },
      agency: { name: 'Morada Prime', reviewScores: [{ criterion: 'SERVICE', score: 4 }] },
      comment: 'Pontual',
    })
    renderPage()

    expect(screen.getByRole('heading', { name: 'Obrigado, Lia!' })).toBeVisible()
    expect(screen.getByText('Você pode alterar até 18 de dezembro.')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Alterar avaliação' }))
    expect(screen.getByLabelText('Quer contar mais? (opcional)')).toHaveValue('Pontual')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() => expect(mocks.mutate).toHaveBeenCalled())
    expect(mocks.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'update' }),
      expect.anything(),
    )
  })

  it('shows the error by code when the link was already used', () => {
    mocks.mutation.error = {
      isAxiosError: true,
      response: { status: 409, data: { error: { code: 'REVIEW_ALREADY_EXISTS' } } },
    }
    renderPage()

    expect(screen.getByText('Esta visita já foi avaliada por este link.')).toBeVisible()
  })

  it('explains a closed invitation and an unknown link', () => {
    mocks.query.data = invitation({ state: 'CLOSED' })
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <VisitReviewPage token={'a'.repeat(43)} initialScore={null} />
      </ThemeProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Este convite foi encerrado' })).toBeVisible()
    unmount()

    mocks.query = { isPending: false, data: undefined }
    renderPage()
    expect(screen.getByRole('heading', { name: 'Não encontramos este convite' })).toBeVisible()
  })
})
