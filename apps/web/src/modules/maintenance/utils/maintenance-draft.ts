import { maintenanceDraftSaveDelayMs } from '../config/maintenance-draft'
import { maintenanceDraftSchema } from '../schemas/maintenance-draft-schema'
import type { MaintenanceTicketFormValues } from '../types/maintenance'

export function maintenanceDraftKey(tenantId?: string, userId?: string) {
  return tenantId && userId ? `maintenance-draft:v1:${tenantId}:${userId}` : null
}

export function parseMaintenanceDraft(value: unknown): MaintenanceTicketFormValues | null {
  const parsed = maintenanceDraftSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function readMaintenanceDraft(key: string | null): MaintenanceTicketFormValues | null {
  if (!key) return null
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? parseMaintenanceDraft(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function writeMaintenanceDraft(
  key: string | null,
  values: MaintenanceTicketFormValues | null,
) {
  if (!key) return
  try {
    if (values) window.localStorage.setItem(key, JSON.stringify(values))
    else window.localStorage.removeItem(key)
  } catch {}
}

export function createMaintenanceDraftWriter(
  key: string | null,
  delayMs = maintenanceDraftSaveDelayMs,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: { values: MaintenanceTicketFormValues | null } | undefined
  function cancel() {
    clearTimeout(timer)
    timer = undefined
    pending = undefined
  }
  function flush() {
    const next = pending
    cancel()
    if (next) writeMaintenanceDraft(key, next.values)
  }
  function schedule(values: MaintenanceTicketFormValues | null) {
    clearTimeout(timer)
    pending = { values }
    timer = setTimeout(flush, delayMs)
  }
  return { schedule, flush, cancel }
}
