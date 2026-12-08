import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { SearchResultsToolbar } from '../../components/search-results/SearchResultsToolbar'

describe('SearchResultsToolbar', () => {
  it('names the sort select so assistive technology can announce it', async () => {
    const user = userEvent.setup()
    const setSortOption = vi.fn()
    render(
      <ThemeProvider theme={theme}>
        <SearchResultsToolbar
          resultCount={2}
          setSortOption={setSortOption}
          setViewMode={vi.fn()}
          sortOption="relevancia"
          viewMode="grid"
        />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('combobox', { name: 'Ordenar imóveis' }))
    await user.click(await screen.findByRole('option', { name: 'Menor preço' }))

    expect(setSortOption).toHaveBeenCalledWith('menor-preco')
  })
})
