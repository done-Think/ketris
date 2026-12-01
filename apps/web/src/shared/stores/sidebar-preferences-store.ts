import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { SidebarPreferencesState } from '@shared/types'

export const useSidebarPreferencesStore = create<SidebarPreferencesState>()(
  persist(
    (set) => ({
      isCollapsed: false,
      setCollapsed: (isCollapsed) => set({ isCollapsed }),
      toggleCollapsed: () => set((state) => ({ isCollapsed: !state.isCollapsed })),
    }),
    {
      name: 'ketris-sidebar-preferences',
      partialize: (state) => ({ isCollapsed: state.isCollapsed }),
      // The server always renders the expanded sidebar. Reading localStorage at creation would make
      // the first client render differ from the server HTML; it is read after mount instead.
      skipHydration: true,
    },
  ),
)

/** Applies the saved sidebar preference after hydration. Call it from every shell that uses it. */
export function useRehydrateSidebarPreferences(): void {
  useEffect(() => {
    // Once per page load: later shell remounts already have the saved value in memory.
    if (!useSidebarPreferencesStore.persist.hasHydrated()) {
      void useSidebarPreferencesStore.persist.rehydrate()
    }
  }, [])
}
