import type { PlatformActorKey } from '../hooks/use-platform-actor'
import type { ReviewModerationQueueQuery } from '../types/review-moderation'
import type { TenantListQuery } from '../types/tenant'

export const platformQueryKeys = {
  all: (actor: PlatformActorKey) => ['platform', ...actor] as const,
  tenants: (actor: PlatformActorKey) => [...platformQueryKeys.all(actor), 'tenants'] as const,
  tenantPage: (actor: PlatformActorKey, query: TenantListQuery) =>
    [...platformQueryKeys.tenants(actor), 'page', query] as const,
  tenant: (actor: PlatformActorKey, tenantId: string) =>
    [...platformQueryKeys.tenants(actor), 'detail', tenantId] as const,
  tenantUsers: (actor: PlatformActorKey, tenantId: string) =>
    [...platformQueryKeys.tenants(actor), 'users', tenantId] as const,
  tenantUsersPage: (actor: PlatformActorKey, tenantId: string, page: number, pageSize: number) =>
    [...platformQueryKeys.tenantUsers(actor, tenantId), page, pageSize] as const,
  tenantInvoices: (actor: PlatformActorKey, tenantId: string) =>
    [...platformQueryKeys.tenants(actor), 'invoices', tenantId] as const,
  admins: (actor: PlatformActorKey) => [...platformQueryKeys.all(actor), 'admins'] as const,
  plans: (actor: PlatformActorKey) => [...platformQueryKeys.all(actor), 'plans'] as const,
  finance: (actor: PlatformActorKey) => [...platformQueryKeys.all(actor), 'finance'] as const,
  overview: (actor: PlatformActorKey) => [...platformQueryKeys.all(actor), 'overview'] as const,
  systemHealth: (actor: PlatformActorKey) =>
    [...platformQueryKeys.all(actor), 'system-health'] as const,
  reviewModeration: (actor: PlatformActorKey) =>
    [...platformQueryKeys.all(actor), 'review-moderation'] as const,
  reviewModerationQueue: (actor: PlatformActorKey, query: ReviewModerationQueueQuery) =>
    [...platformQueryKeys.reviewModeration(actor), 'queue', query] as const,
  reviewModerationSummary: (actor: PlatformActorKey) =>
    [...platformQueryKeys.reviewModeration(actor), 'summary'] as const,
  reviewModerationDetail: (actor: PlatformActorKey, reviewId: string) =>
    [...platformQueryKeys.reviewModeration(actor), 'detail', reviewId] as const,
}
