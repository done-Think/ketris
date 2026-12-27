import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useEventNotifications } from '../hooks/use-event-notifications'
import { notificationsService } from '../services/notifications-service'

vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: 'authenticated',
    data: { scope: 'tenant', accessToken: 'token', user: { id: 'renter-1' } },
  }),
}))
vi.mock('../services/notifications-service', () => ({
  notificationsService: { list: vi.fn(), markRead: vi.fn() },
}))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useEventNotifications', () => {
  it('fills the title placeholders with the notice params', async () => {
    vi.mocked(notificationsService.list).mockResolvedValue({
      unreadCount: 1,
      items: [
        {
          id: 'n1',
          kind: 'CONTRACT_REVIEW_OPEN',
          params: { agency: 'Morada Prime', property: 'Studio', moment: 'periodic' },
          href: '/dashboard/contracts/c1',
          read: false,
          createdAt: '2026-12-22T12:00:00.000Z',
        },
      ],
    })

    const { result } = renderHook(() => useEventNotifications(), { wrapper })

    await waitFor(() => expect(result.current).toHaveLength(1))
    expect(result.current[0].title).toBe('Hora de avaliar a Morada Prime')
    expect(result.current[0].message).toContain('Studio')
  })
})
