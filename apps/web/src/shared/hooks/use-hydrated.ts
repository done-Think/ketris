import { useSyncExternalStore } from 'react'

const subscribe = () => () => undefined

// False while the server-rendered HTML is still being taken over by React, true afterwards. Anything
// the person does before that moment (typing, tapping) is dropped by hydration, so controls that
// depend on React state stay read-only or disabled until then.
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
