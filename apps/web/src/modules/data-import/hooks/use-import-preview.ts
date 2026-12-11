import { useMutation } from '@tanstack/react-query'

import { useQueryScope } from '@shared/hooks/use-query-scope'

import { importQueryKeys } from '../config/import-query-keys'
import { importService } from '../services/import-service'
import type { ImportKind } from '../types/data-import'

export function useImportPreview(kind: ImportKind) {
  const { scope } = useQueryScope()

  return useMutation({
    mutationKey: importQueryKeys.preview(scope, kind),
    mutationFn: (file: File) => importService.preview(kind, file),
  })
}
