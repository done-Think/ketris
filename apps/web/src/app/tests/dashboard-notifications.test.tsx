const sources = vi.hoisted(() => ({
  faceCheck: [
    { id: 'verification', kind: 'faceCheckVerification', title: 'Verificação', message: 'm' },
  ],
  agenda: [{ id: 'visit', kind: 'todayVisit', title: 'Visita', message: 'm' }],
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
  it('shows pending verifications before agenda notifications and keeps a stable list', () => {
    const { result, rerender } = renderHook(() => useAppDashboardNotifications())
    const first = result.current

    rerender()

    expect(first.map((notification) => notification.id)).toEqual(['verification', 'visit'])
    expect(result.current).toBe(first)
  })
})
