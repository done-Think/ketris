import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useDashboardAgendaNotifications } from '../../hooks/use-dashboard-agenda-notifications'
import { agendaService } from '../../services/agenda-service'
import { AgendaQueryTestProvider } from '../fixtures/agenda-query-provider'
import type { AgendaEventApi } from '../../types/agenda-event'

const { session } = vi.hoisted(() => ({
  session: {
    tenantId: 'tenant',
    user: { id: 'u1' },
    role: 'OWNER',
    scope: 'tenant',
    accessToken: 'actor-token',
    authUnavailable: false,
  },
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: session, status: 'authenticated' }),
}))
vi.mock('../../services/agenda-service', () => ({
  agendaService: { listNotificationSources: vi.fn() },
}))
beforeEach(() => {
  vi.resetAllMocks()
  session.user.id = 'u1'
  session.role = 'OWNER'
  session.accessToken = 'actor-token'
  session.authUnavailable = false
})
it('isola o sino entre usuários e papéis e usa o rótulo autorizado do imóvel', async () => {
  const event = {
    id: 'private',
    title: 'Visita',
    kind: 'VISIT',
    status: 'CONFIRMED',
    start: new Date().toISOString(),
    propertyReference: null,
    propertyLabel: 'Apartamento autorizado',
    participantName: 'Cliente',
  } as AgendaEventApi
  vi.mocked(agendaService.listNotificationSources)
    .mockResolvedValueOnce([event])
    .mockResolvedValue([])
  const { result, rerender } = renderHook(() => useDashboardAgendaNotifications(), {
    wrapper: AgendaQueryTestProvider,
  })
  await waitFor(() => expect(result.current).toHaveLength(1))
  expect(agendaService.listNotificationSources).toHaveBeenCalledWith(
    expect.any(String),
    expect.any(String),
    'actor-token',
    expect.any(AbortSignal),
  )
  expect(result.current[0].message).toContain('Apartamento autorizado')
  session.user.id = 'u2'
  rerender()
  expect(result.current).toEqual([])
  await waitFor(() => expect(agendaService.listNotificationSources).toHaveBeenCalledTimes(2))
  session.role = 'AGENT'
  rerender()
  expect(result.current).toEqual([])
  await waitFor(() => expect(agendaService.listNotificationSources).toHaveBeenCalledTimes(3))
})

it('aguarda um token válido antes de consultar as notificações', async () => {
  session.accessToken = ''
  vi.mocked(agendaService.listNotificationSources).mockResolvedValue([])
  const view = renderHook(() => useDashboardAgendaNotifications(), {
    wrapper: AgendaQueryTestProvider,
  })
  expect(agendaService.listNotificationSources).not.toHaveBeenCalled()
  session.accessToken = 'actor-token'
  session.authUnavailable = true
  view.rerender()
  expect(agendaService.listNotificationSources).not.toHaveBeenCalled()
  session.authUnavailable = false
  view.rerender()
  await waitFor(() => expect(agendaService.listNotificationSources).toHaveBeenCalledTimes(1))
})
it('não consulta notificações sem usuário resolvido ou para locatários', () => {
  session.user.id = ''
  const { rerender } = renderHook(() => useDashboardAgendaNotifications(), {
    wrapper: AgendaQueryTestProvider,
  })
  session.user.id = 'u1'
  session.role = 'RENTER'
  rerender()
  expect(agendaService.listNotificationSources).not.toHaveBeenCalled()
})

it('não avisa no sino sobre visita de hoje que já tem resultado registrado', async () => {
  const visit = {
    id: 'visit',
    title: 'Visita',
    kind: 'VISIT',
    start: new Date().toISOString(),
    propertyReference: 'Apto',
    propertyLabel: null,
    participantName: 'Cliente',
  }
  vi.mocked(agendaService.listNotificationSources).mockResolvedValue([
    { ...visit, status: 'CONFIRMED' },
    { ...visit, id: 'done', status: 'COMPLETED' },
    { ...visit, id: 'absent', status: 'NO_SHOW' },
  ] as AgendaEventApi[])
  const { result } = renderHook(() => useDashboardAgendaNotifications(), {
    wrapper: AgendaQueryTestProvider,
  })

  await waitFor(() => expect(result.current).toHaveLength(1))
  expect(result.current[0].id).toBe('visit-today-visit')
})
