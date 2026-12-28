'use client'

import { useCallback, useSyncExternalStore } from 'react'

const storagePrefix = 'ketris.dashboard.trialLastDay'
const changeEvent = 'ketris.dashboard.trialLastDayChanged'
const dismissedValue = 'dismissed'
const fallbackDismissals = new Set<string>()

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === dismissedValue
  } catch {
    return fallbackDismissals.has(key)
  }
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener)
  window.addEventListener(changeEvent, listener)
  return () => {
    window.removeEventListener('storage', listener)
    window.removeEventListener(changeEvent, listener)
  }
}

export function useTrialLastDayDismissal(tenantId: string, day: string) {
  const key = `${storagePrefix}.${tenantId}.${day}`
  const dismissed = useSyncExternalStore(
    subscribe,
    () => readDismissed(key),
    () => true,
  )
  const dismiss = useCallback(() => {
    fallbackDismissals.add(key)
    try {
      window.localStorage.setItem(key, dismissedValue)
    } catch {}
    window.dispatchEvent(new Event(changeEvent))
  }, [key])

  return [dismissed, dismiss] as const
}
