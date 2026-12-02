const session = vi.hoisted(() => ({
  current: { tenantId: 'tenant-a', user: { id: 'user-1' }, role: 'OWNER' },
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: session.current }),
}))
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { keepPreviousInScope, useQueryScope } from '@shared/hooks/use-query-scope'

function useScopedList(page: number, load: (page: number) => Promise<string>) {
  const { scope } = useQueryScope()
  return useQuery({
    // The scope is deliberately NOT at a fixed position: the guard must not depend on key shape.
    queryKey: ['list', page, ...scope],
    queryFn: () => load(page),
    meta: { scope },
    placeholderData: keepPreviousInScope(scope),
  })
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const pending: Record<number, (value: string) => void> = {}
  const load = vi.fn((page: number) => new Promise<string>((resolve) => (pending[page] = resolve)))
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const hook = renderHook(({ page }) => useScopedList(page, load), {
    wrapper,
    initialProps: { page: 1 },
  })
  return { ...hook, pending }
}

describe('useQueryScope', () => {
  it('returns the same scope tuple while the session does not change', () => {
    const { result, rerender } = renderHook(() => useQueryScope())
    const first = result.current.scope
    rerender()
    expect(result.current.scope).toBe(first)
    expect(first).toEqual(['tenant-a', 'user-1', 'OWNER'])
  })
})

describe('keepPreviousInScope', () => {
  it('keeps the previous page visible while the next page of the same scope loads', async () => {
    session.current = { tenantId: 'tenant-a', user: { id: 'user-1' }, role: 'OWNER' }
    const { result, rerender, pending } = setup()
    pending[1]('page 1 of tenant-a')
    await waitFor(() => expect(result.current.data).toBe('page 1 of tenant-a'))

    rerender({ page: 2 })

    expect(result.current.isPlaceholderData).toBe(true)
    expect(result.current.data).toBe('page 1 of tenant-a')
  })

  it.each([
    ['tenant', { tenantId: 'tenant-b', user: { id: 'user-1' }, role: 'OWNER' }],
    ['user', { tenantId: 'tenant-a', user: { id: 'user-2' }, role: 'OWNER' }],
    ['role', { tenantId: 'tenant-a', user: { id: 'user-1' }, role: 'AGENT' }],
  ])('never shows data of the previous %s after a session switch', async (_, next) => {
    session.current = { tenantId: 'tenant-a', user: { id: 'user-1' }, role: 'OWNER' }
    const { result, rerender, pending } = setup()
    pending[1]('page 1 of tenant-a')
    await waitFor(() => expect(result.current.data).toBe('page 1 of tenant-a'))

    session.current = next
    rerender({ page: 2 })

    expect(result.current.data).toBeUndefined()
    expect(result.current.isPlaceholderData).toBe(false)
  })
})
