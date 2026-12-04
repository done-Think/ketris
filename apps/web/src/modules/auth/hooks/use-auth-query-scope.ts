import { useQueryScope } from '@shared/hooks/use-query-scope'

import type { AuthQueryScope } from '../types/query'
import type { Role } from '../types/role'

export function useAuthQueryScope(): AuthQueryScope {
  const { tenantId, userId, role } = useQueryScope()
  return { tenantId, userId, role: role as Role | undefined }
}
