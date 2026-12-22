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
      'imóvel de venda ou de venda e aluguel passa para vendido, com uma única cobrança.',
    )
  })

  it('keeps a hidden step mounted but out of sight', () => {
    renderPanel(true)

    const panel = screen.getByRole('tabpanel', { hidden: true })
    const panelClass = Array.from(panel.classList).find((name) => name.startsWith('css-'))
    const rules = Array.from(document.styleSheets).flatMap((sheet) =>
      Array.from(sheet.cssRules, (rule) => rule.cssText),
    )

    expect(panel).not.toBeVisible()
    expect(rules).toContainEqual(
      expect.stringMatching(new RegExp(`^\\.${panelClass}\\[hidden\\] \\{\\s*display: none;`)),
    )
  })
})
