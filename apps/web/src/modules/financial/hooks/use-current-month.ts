import { useSyncExternalStore } from 'react'

import { monthKey } from '../utils/month'

const checkIntervalMs = 60_000

function subscribe(onChange: () => void) {
  const interval = window.setInterval(onChange, checkIntervalMs)
  window.addEventListener('focus', onChange)
  document.addEventListener('visibilitychange', onChange)
  return () => {
    window.clearInterval(interval)
    window.removeEventListener('focus', onChange)
    document.removeEventListener('visibilitychange', onChange)
  }
}

function currentMonth() {
  return monthKey(new Date())
}

export function useCurrentMonth(): string {
  return useSyncExternalStore(subscribe, currentMonth, currentMonth)
}
