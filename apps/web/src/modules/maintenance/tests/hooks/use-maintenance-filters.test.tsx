import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMaintenanceFilters } from '../../hooks/use-maintenance-filters'

const page = vi.hoisted(() => ({
  locale: 'pt-BR',
  search: '',
  router: { replace: vi.fn() },
}))

vi.mock('next-intl', async () => ({
  ...(await vi.importActual<typeof import('next-intl')>('next-intl')),
  useLocale: () => page.locale,
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(page.search),
}))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => page.router }))

describe('useMaintenanceFilters', () => {
  beforeEach(() => {
    page.locale = 'pt-BR'
    page.search = ''
    page.router.replace.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('starts on the first page of all tickets in the current locale', () => {
    const { result } = renderHook(() => useMaintenanceFilters())
    expect(result.current.listFilters).toEqual({
      archived: false,
      locale: 'pt-BR',
      status: undefined,
      priority: undefined,
      propertyId: undefined,
      contractId: undefined,
      category: undefined,
      search: undefined,
      page: 1,
      pageSize: 5,
    })
  })

  it.each([
    ['en-US', 'en-US'],
    ['es-ES', 'es-ES'],
    ['fr-FR', 'pt-BR'],
  ])('requests tickets in %s using the shared locale resolution', (locale, expected) => {
    page.locale = locale
    const { result } = renderHook(() => useMaintenanceFilters())
    expect(result.current.listFilters.locale).toBe(expected)
  })

  it('maps the urgent tab to priority and the status tabs to the API status', () => {
    const { result } = renderHook(() => useMaintenanceFilters())
    act(() => result.current.handleActiveFilterChange('urgent'))
    expect(result.current.listFilters).toMatchObject({ priority: 'URGENT', status: undefined })
    act(() => result.current.handleActiveFilterChange('inProgress'))
    expect(result.current.listFilters).toMatchObject({
      priority: undefined,
      status: 'IN_PROGRESS',
    })
  })

  it('goes back to the first page whenever a filter changes', () => {
    const { result } = renderHook(() => useMaintenanceFilters())
    act(() => result.current.setCurrentPage(3))
    expect(result.current.listFilters.page).toBe(3)
    act(() => result.current.handlePropertyFilterChange('property-1'))
    expect(result.current.filters.currentPage).toBe(1)
    expect(result.current.listFilters).toMatchObject({ propertyId: 'property-1', page: 1 })
    act(() => result.current.setCurrentPage(2))
    act(() => result.current.handleCategoryFilterChange('PLUMBING'))
    act(() => result.current.setArchived(true))
    act(() => result.current.setRowsPerPage(10))
    expect(result.current.listFilters).toMatchObject({
      category: 'PLUMBING',
      archived: true,
      pageSize: 10,
      page: 1,
    })
  })

  it('waits for the typing pause and trims the search before requesting it', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useMaintenanceFilters())
    act(() => result.current.setSearch('  vazamento '))
    expect(result.current.filters.search).toBe('  vazamento ')
    expect(result.current.listFilters.search).toBeUndefined()
    act(() => vi.advanceTimersByTime(300))
    expect(result.current.listFilters.search).toBe('vazamento')
  })

  it('keeps the same request filters between renders while nothing changes', () => {
    const { result, rerender } = renderHook(() => useMaintenanceFilters())
    const first = result.current.listFilters
    rerender()
    expect(result.current.listFilters).toBe(first)
  })

  it('reads the contract from the URL and clears it back to the full list', () => {
    page.search = 'contractId=contract-1'
    const { result } = renderHook(() => useMaintenanceFilters())
    expect(result.current.contractFilter).toBe('contract-1')
    expect(result.current.listFilters.contractId).toBe('contract-1')
    act(() => result.current.setCurrentPage(2))
    act(() => result.current.clearContractFilter())
    expect(result.current.filters.currentPage).toBe(1)
    expect(page.router.replace).toHaveBeenCalledWith('/dashboard/maintenance')
  })
})
