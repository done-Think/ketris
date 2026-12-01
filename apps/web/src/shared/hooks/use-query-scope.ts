'use client'

import type { Query } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useTenantSessionScope } from './use-tenant-session-scope'

/** Who the cached data belongs to. Always spread into query keys as separate segments. */
export type QueryScope = readonly [
  tenantId: string | null,
  userId: string | null,
  role: string | null,
]

/**
 * Single scope convention for tenant data in query keys (DTK-236). Pass the tuple as
 * `meta: { scope }` too, so `keepPreviousInScope` can compare scopes without relying on the
 * position of each segment in the key.
 */
export function useQueryScope() {
  const { tenantId, userId, role, enabled } = useTenantSessionScope()
  const scope = useMemo<QueryScope>(
    () => [tenantId ?? null, userId ?? null, role ?? null],
    [tenantId, userId, role],
  )
  return { scope, tenantId, userId, role, enabled }
}

function sameScope(a: QueryScope | undefined, b: QueryScope): boolean {
  return a !== undefined && a.length === b.length && a.every((segment, i) => segment === b[i])
}

/**
 * `placeholderData` that keeps the previous result only when it belongs to the same tenant, user
 * and role. After a session switch the query starts empty instead of showing another account's data.
 */
export function keepPreviousInScope(scope: QueryScope) {
  return <T>(previous: T | undefined, previousQuery?: Query<T, Error, T, readonly unknown[]>) =>
    sameScope(previousQuery?.meta?.scope, scope) ? previous : undefined
}
