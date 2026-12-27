import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { theme } from '@shared/theme/theme'

import { PublicProfileReviews } from '../../components/profile/PublicProfileReviews'
import type { PublicReviewSubjectType, PublicReviewSummary } from '../../types/review-rating'

function renderReviews(
  summary: PublicReviewSummary,
  subjectType: PublicReviewSubjectType = 'BROKER',
) {
  render(
    <ThemeProvider theme={theme}>
      <PublicProfileReviews
        accentColor="#CC0261"
        summary={summary}
        subjectName="Morada Prime"
        subjectType={subjectType}
      />
    </ThemeProvider>,
  )
}

describe('PublicProfileReviews', () => {
  it('shows the average, the count and one bar per rating from 5 to 1', () => {
    renderReviews({
      average: 4.7,
      count: 23,
      distribution: [18, 3, 1, 1, 0],
      reviewerTypes: [],
      criteria: [],
    })

    expect(screen.getByRole('heading', { name: 'Avaliações' })).toBeVisible()
    expect(screen.getByText('4,7')).toBeVisible()
    expect(screen.getByText('23 avaliações')).toBeVisible()
    const rows = within(screen.getByRole('list', { name: 'Avaliações por nota' })).getAllByRole(
      'listitem',
    )
    expect(rows.map((row) => row.textContent)).toEqual(['518', '43', '31', '21', '10'])
    expect(screen.getByRole('progressbar', { name: '5 estrelas: 18' })).toHaveAttribute(
      'aria-valuenow',
      '78',
    )
    expect(
      screen.getByText('Notas dadas por clientes depois de visitas com Morada Prime.'),
    ).toBeVisible()
  })

  it('explains when the rating shows up', () => {
    renderReviews(null)

    expect(screen.getByText(/a partir de 3 avaliações/)).toBeVisible()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('splits the agency rating by who rated and shows the contract criteria', () => {
    renderReviews(
      {
        average: 4.4,
        count: 25,
        distribution: [9, 12, 3, 1, 0],
        reviewerTypes: [
          { type: 'RENTER', average: 4.6, count: 8 },
          { type: 'LANDLORD', average: null, count: 2 },
          { type: 'VISITOR', average: null, count: 0 },
        ],
        criteria: [
          { criterion: 'SERVICE', average: 4.5, count: 11 },
          { criterion: 'BILLING_CLARITY', average: null, count: 2 },
        ],
      },
      'AGENCY',
    )

    expect(screen.getByRole('heading', { name: 'Por quem avaliou' })).toBeVisible()
    expect(screen.getByText('Inquilinos')).toBeVisible()
    expect(screen.getByText('4,6')).toBeVisible()
    expect(screen.getByText('8 avaliações')).toBeVisible()
    expect(screen.getByText('Poucas avaliações ainda')).toBeVisible()
    expect(screen.getByText('Sem avaliações')).toBeVisible()
    const criteria = within(screen.getByRole('list', { name: 'Administração do contrato' }))
    expect(criteria.getByRole('progressbar', { name: 'Atendimento' })).toHaveAttribute(
      'aria-valuenow',
      '90',
    )
    expect(criteria.getByText('—')).toBeVisible()
    expect(
      screen.getByText(
        'Notas de inquilinos e proprietários com contrato na Morada Prime e de clientes depois de visitas.',
      ),
    ).toBeVisible()
  })

  it('keeps the broker profile without the breakdown', () => {
    renderReviews({
      average: 4.7,
      count: 3,
      distribution: [2, 1, 0, 0, 0],
      reviewerTypes: [],
      criteria: [],
    })

    expect(screen.queryByRole('heading', { name: 'Por quem avaliou' })).not.toBeInTheDocument()
  })

  it('explains the agency empty state with contract reviews', () => {
    renderReviews(null, 'AGENCY')

    expect(screen.getByText(/inquilinos, proprietários ou clientes/)).toBeVisible()
  })
})
