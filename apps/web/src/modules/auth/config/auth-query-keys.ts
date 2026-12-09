import { queryDomainKeys } from '@shared/config/query-domains'
import type { AuthQueryScope } from '../types/query'

export const authQueryKeys = {
  scope: (scope: AuthQueryScope) =>
    [
      ...queryDomainKeys.auth,
      scope.tenantId ?? null,
      scope.userId ?? null,
      scope.role ?? null,
    ] as const,
  users: (scope: AuthQueryScope) => [...authQueryKeys.scope(scope), 'users'] as const,
  agencySearch: (query: string) => ['register', 'agencies', query] as const,
  currentUser: (scope: AuthQueryScope) => [...authQueryKeys.scope(scope), 'current-user'] as const,
}
