const sources = vi.hoisted(() => ({
  faceCheck: [
    { id: 'verification', kind: 'faceCheckVerification', title: 'Verificação', message: 'm' },
  ],
  agenda: [{ id: 'visit', kind: 'todayVisit', title: 'Visita', message: 'm' }],
  events: [{ id: 'event-1', kind: 'event', title: 'Evento', message: 'm' }],
}))
vi.mock('@modules/notifications/dashboard-notifications', () => ({
  useEventNotifications: () => sources.events,
}))
vi.mock('@modules/face_check/dashboard-notifications', () => ({
  useDashboardFaceCheckNotifications: () => sources.faceCheck,
}))
vi.mock('@modules/agenda/dashboard-notifications', () => ({
  useDashboardAgendaNotifications: () => sources.agenda,
}))
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useAppDashboardNotifications } from '../dashboard-notifications'

describe('useAppDashboardNotifications', () => {
  it('shows lease events, then pending verifications, then agenda notices as a stable list', () => {
    const { result, rerender } = renderHook(() => useAppDashboardNotifications())
    const first = result.current

    rerender()

    expect(first.map((notification) => notification.id)).toEqual([
      'event-1',
      'verification',
      'visit',
    ])
    expect(result.current).toBe(first)
  })
})
