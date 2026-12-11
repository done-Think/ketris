import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { ImportStepPanel } from '../../components/ImportStepPanel'

vi.mock('@shared/hooks/use-query-scope', () => ({
  useQueryScope: () => ({ scope: ['tenant-1', 'owner-1', 'OWNER'] }),
}))

function renderPanel(hidden: boolean) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider theme={theme}>
        <ImportStepPanel kind="contracts" hidden={hidden} />
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

describe('ImportStepPanel', () => {
  it('explains that contracts come in active and depend on the imported properties', () => {
    renderPanel(false)

    expect(screen.getByRole('tabpanel')).toHaveTextContent(
      'O contrato entra ativo, sem pedir assinatura, com as cobranças a partir de hoje.',
    )
  })

  it('keeps a hidden step mounted but out of sight', () => {
    renderPanel(true)

    expect(screen.getByRole('tabpanel', { hidden: true })).not.toBeVisible()
  })
})
