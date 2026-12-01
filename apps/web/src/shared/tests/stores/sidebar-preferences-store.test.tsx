import { renderHook, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const storageKey = 'ketris-sidebar-preferences'

async function loadStore() {
  vi.resetModules()
  return import('@shared/stores/sidebar-preferences-store')
}

describe('sidebar preferences store', () => {
  beforeEach(() => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ state: { isCollapsed: true }, version: 0 }),
    )
  })
  afterEach(() => window.localStorage.clear())

  it('starts with the server state, so the first client render matches the server HTML', async () => {
    const { useSidebarPreferencesStore } = await loadStore()

    function Sidebar() {
      const collapsed = useSidebarPreferencesStore((state) => state.isCollapsed)
      return <nav data-collapsed={String(collapsed)} />
    }

    expect(useSidebarPreferencesStore.getState().isCollapsed).toBe(false)
    expect(renderToString(<Sidebar />)).toContain('data-collapsed="false"')
  })

  it('reads storage only once, not on every shell remount', async () => {
    const { useSidebarPreferencesStore, useRehydrateSidebarPreferences } = await loadStore()
    const rehydrate = vi.spyOn(useSidebarPreferencesStore.persist, 'rehydrate')

    const first = renderHook(() => useRehydrateSidebarPreferences())
    await waitFor(() => expect(useSidebarPreferencesStore.persist.hasHydrated()).toBe(true))
    first.unmount()
    renderHook(() => useRehydrateSidebarPreferences())

    expect(rehydrate).toHaveBeenCalledTimes(1)
  })

  it('applies the saved preference after mount', async () => {
    const { useSidebarPreferencesStore, useRehydrateSidebarPreferences } = await loadStore()

    renderHook(() => useRehydrateSidebarPreferences())

    await waitFor(() => expect(useSidebarPreferencesStore.getState().isCollapsed).toBe(true))
  })
})
