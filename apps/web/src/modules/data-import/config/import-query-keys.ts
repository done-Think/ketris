import type { QueryScope } from '@shared/hooks/use-query-scope'
import type { ImportKind } from '../types/data-import'

export const importQueryKeys = {
  all: (scope: QueryScope) => ['data-import', ...scope] as const,
  preview: (scope: QueryScope, kind: ImportKind) =>
    [...importQueryKeys.all(scope), kind, 'preview'] as const,
  commit: (scope: QueryScope, kind: ImportKind) =>
    [...importQueryKeys.all(scope), kind, 'commit'] as const,
}
