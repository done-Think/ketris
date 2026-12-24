import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { theme } from '@shared/theme/theme'

import { PublicProfileReviews } from '../../components/profile/PublicProfileReviews'
import type { PublicReviewSummary } from '../../types/review-rating'

function renderReviews(summary: PublicReviewSummary) {
  render(
    <ThemeProvider theme={theme}>
      <PublicProfileReviews accentColor="#CC0261" summary={summary} subjectName="Morada Prime" />
    </ThemeProvider>,
  )
}

describe('PublicProfileReviews', () => {
  it('shows the average, the count and one bar per rating from 5 to 1', () => {
    renderReviews({ average: 4.7, count: 23, distribution: [18, 3, 1, 1, 0] })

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
})
