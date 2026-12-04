import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useMaintenanceDashboardView } from '../../hooks/use-maintenance-dashboard-view'
import type { MaintenanceDashboardViewSource } from '../../types/maintenance-dashboard'
import type { ListMaintenanceTicketsResponse, MaintenanceOptions } from '../../types/service'
import { maintenanceTicketListItemFixture } from '../fixtures/maintenance-ticket'

vi.mock('next-intl', async () => {
  const actual = await vi.importActual<typeof import('next-intl')>('next-intl')
  const messages = (await import('@/i18n/messages/pt-BR/dashboard.json')).default
  const { defaultTimeZone, formats } = await import('@/i18n/formats')
  const formatter = actual.createFormatter({
    locale: 'pt-BR',
    timeZone: defaultTimeZone,
    formats,
  })
  const translator = actual.createTranslator({
    locale: 'pt-BR',
    messages: { dashboard: messages },
    namespace: 'dashboard.maintenance',
    formats,
  })
  return { ...actual, useFormatter: () => formatter, useTranslations: () => translator }
})

function contract(id: string, propertyId: string, propertyTitle: string) {
  return {
    id,
    code: id.toUpperCase(),
    propertyId,
    propertyTitle,
    agentId: 'agent-1',
    ownerId: null,
    renterIds: [],
    parties: [],
  }
}

const options = {
  contracts: [
    contract('contract-1', 'property-1', 'Casa Jardim'),
    contract('contract-2', 'property-1', 'Casa Jardim'),
    contract('contract-3', 'property-2', 'Apartamento Centro'),
  ],
  users: [],
} as unknown as MaintenanceOptions

function ticketsPage(averageResolutionDays: number | null): ListMaintenanceTicketsResponse {
  return {
    items: [maintenanceTicketListItemFixture({ id: 'ticket-1' })],
    totalCount: 7,
    pagination: { page: 1, pageSize: 5, totalCount: 7, pageCount: 2 },
    summary: {
      totalCount: 7,
      urgentCount: 2,
      byStatus: { OPEN: 3, IN_PROGRESS: 4 },
      averageResolutionDays,
    },
  } as unknown as ListMaintenanceTicketsResponse
}

function render(source: MaintenanceDashboardViewSource) {
  return renderHook((props: MaintenanceDashboardViewSource) => useMaintenanceDashboardView(props), {
    initialProps: source,
  })
}

describe('useMaintenanceDashboardView', () => {
  it('lists each contract property once in the property filter', () => {
    const { result } = render({ tickets: undefined, options })
    expect(result.current.properties).toEqual([
      { id: 'property-1', title: 'Casa Jardim' },
      { id: 'property-2', title: 'Apartamento Centro' },
    ])
    expect(result.current.pagedTickets).toEqual([])
  })

  it('shows the server-wide metrics and the average resolution only when it exists', () => {
    const withAverage = render({ tickets: ticketsPage(2.25), options })
    expect(withAverage.result.current.metrics).toEqual([
      { label: 'open', value: '3' },
      { label: 'urgent', value: '2' },
      { label: 'averageResolution', value: '2,3 dias' },
    ])
    const withoutAverage = render({ tickets: ticketsPage(null), options })
    expect(withoutAverage.result.current.metrics.map((metric) => metric.label)).toEqual([
      'open',
      'urgent',
    ])
  })

  it('counts each tab from the server summary', () => {
    const { result } = render({ tickets: ticketsPage(null), options })
    expect(result.current.getFilterCount('all')).toBe(7)
    expect(result.current.getFilterCount('urgent')).toBe(2)
    expect(result.current.getFilterCount('open')).toBe(3)
    expect(result.current.getFilterCount('inProgress')).toBe(4)
    expect(result.current.getFilterCount('resolved')).toBe(0)
    expect(result.current.pagedTickets.map((ticket) => ticket.id)).toEqual(['ticket-1'])
  })

  it('reuses the derived values while the tickets and options stay the same', () => {
    const tickets = ticketsPage(1)
    const { result, rerender } = render({ tickets, options })
    const first = result.current
    rerender({ tickets, options })
    expect(result.current.properties).toBe(first.properties)
    expect(result.current.pagedTickets).toBe(first.pagedTickets)
    expect(result.current.metrics).toBe(first.metrics)
    expect(result.current.getFilterCount).toBe(first.getFilterCount)
    rerender({ tickets: ticketsPage(1), options })
    expect(result.current.pagedTickets).not.toBe(first.pagedTickets)
    expect(result.current.properties).toBe(first.properties)
  })
})
