import type { TenantStatus } from '../types/tenant-account'
import { platformToday } from './prepaid-access'

export const CHARGE_LEAD_DAYS = 5
export const TRIAL_CHARGE_LEAD_DAYS = 0

export interface ChargeScheduleTenant {
  status: TenantStatus
  accessUntil: Date | null
  trialEndsAt: Date | null
  billingExempt: boolean
}

function shiftDays(day: Date, days: number): Date {
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + days))
}

export function chargeDueDate(tenant: ChargeScheduleTenant): Date | null {
  if (tenant.billingExempt) return null
  if (tenant.status === 'ACTIVE') return tenant.accessUntil
  if (tenant.status === 'TRIAL')
    return tenant.trialEndsAt ? platformToday(tenant.trialEndsAt) : null
  return null
}

export function shouldCreateCharge(dueDate: Date, today: Date, status: TenantStatus): boolean {
  const leadDays = status === 'TRIAL' ? TRIAL_CHARGE_LEAD_DAYS : CHARGE_LEAD_DAYS
  return today >= shiftDays(dueDate, -leadDays) && today <= dueDate
}

export function isChargeExpired(dueDate: Date, today: Date): boolean {
  return today > dueDate
}

export function toDateOnly(day: Date): string {
  return day.toISOString().slice(0, 10)
}
