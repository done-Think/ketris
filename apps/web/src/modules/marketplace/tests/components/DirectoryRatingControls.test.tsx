import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { DirectoryRatingControls } from '../../components/directory/DirectoryRatingControls'

function renderControls(minRating: number | null = null) {
  const onSortChange = vi.fn()
  const onMinRatingChange = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <DirectoryRatingControls
        sort="recent"
        minRating={minRating}
        onSortChange={onSortChange}
        onMinRatingChange={onMinRatingChange}
      />
    </ThemeProvider>,
  )
  return { onSortChange, onMinRatingChange }
}

describe('DirectoryRatingControls', () => {
  it('changes the order of the list', async () => {
    const { onSortChange } = renderControls()

    await userEvent.click(screen.getByRole('combobox', { name: 'Ordenar por' }))
    await userEvent.click(within(screen.getByRole('listbox')).getByText('Melhor nota'))

    expect(onSortChange).toHaveBeenCalledWith('rating')
  })

  it('turns the 4 stars filter on and off', async () => {
    const off = renderControls()
    await userEvent.click(screen.getByRole('button', { name: '4★ ou mais' }))
    expect(off.onMinRatingChange).toHaveBeenCalledWith(4)
  })

  it('shows the filter as pressed when it is on', async () => {
    const on = renderControls(4)
    const chip = screen.getByRole('button', { name: '4★ ou mais' })

    expect(chip).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(chip)
    expect(on.onMinRatingChange).toHaveBeenCalledWith(null)
  })
})
