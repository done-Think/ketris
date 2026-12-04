import { ThemeProvider } from '@mui/material'
import { QueryClientProvider } from '@tanstack/react-query'
import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { FinancialDashboardPage } from '../../components/FinancialDashboardPage'
import { listResponse, summary } from '../fixtures/charge'
import { financialServiceMock } from '../fixtures/mocks'
import { createTestQueryClient } from '../fixtures/render'

vi.mock('../../services/financial-service', async () => ({
  financialService: (await import('../fixtures/mocks')).financialServiceMock,
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { user: { id: 'owner' }, tenantId: 'tenant', role: 'OWNER' },
    status: 'authenticated',
  }),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
vi.mock('../../components/FinancialMovementChart', () => ({
  FinancialMovementChart: () => null,
}))

const originalTimeZone = process.env.TZ

function page(children: ReactNode) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </QueryClientProvider>
  )
}

afterEach(() => {
  process.env.TZ = originalTimeZone
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('FinancialDashboardPage hydration', () => {
  it('renders the same month on a UTC server and a São Paulo browser on the last evening of the month', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T02:30:00.000Z'))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const recoverableErrors: unknown[] = []
    financialServiceMock.getSummary.mockResolvedValue(summary())
    financialServiceMock.listCharges.mockResolvedValue(listResponse([]))

    process.env.TZ = 'UTC'
    const container = document.createElement('div')
    container.innerHTML = renderToString(page(<FinancialDashboardPage />))
    document.body.appendChild(container)

    process.env.TZ = 'America/Sao_Paulo'
    const root = await act(async () =>
      hydrateRoot(container, page(<FinancialDashboardPage />), {
        onRecoverableError: (error) => recoverableErrors.push(error),
      }),
    )

    expect(container).toHaveTextContent('novembro de 2026')
    expect(recoverableErrors).toEqual([])
    expect(
      consoleError.mock.calls.filter(([message]) =>
        /did not match|Expected server HTML|Hydration failed|error occurred during hydration/i.test(
          String(message),
        ),
      ),
    ).toEqual([])
    act(() => root.unmount())
    container.remove()
  })
})
