import type { components } from '@shared/types/generated/api'

export type ApiPlatformInvoice = components['schemas']['PlatformInvoice']

export type ListTenantInvoicesResponse = components['schemas']['ListTenantInvoicesResponse']

export type MarkPlatformInvoicePaidResponse =
  components['schemas']['MarkPlatformInvoicePaidResponse']

export type ApiTrialTenant = components['schemas']['TrialTenant']

export interface MarkInvoicePaidInput {
  tenantId: string
  invoiceId: string
}

export interface TenantInvoicesCardProps {
  tenantId: string
  canManage: boolean
}

export type PlatformInvoiceState = 'PAID' | 'OVERDUE' | 'OPEN'
