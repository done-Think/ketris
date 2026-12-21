import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { queryDomainKeys } from '@shared/config/query-domains'
import { importCommitMaxRows } from '@shared/contracts/imports/spreadsheet-limits'
import { useQueryScope } from '@shared/hooks/use-query-scope'

import { importQueryKeys } from '../config/import-query-keys'
import { importInvalidatedDomains } from '../config/import-steps'
import { importService } from '../services/import-service'
import type {
  ImportCommitProgress,
  ImportCommitResult,
  ImportCommitRow,
  ImportKind,
} from '../types/data-import'

export function useImportCommit<Kind extends ImportKind>(kind: Kind) {
  const queryClient = useQueryClient()
  const { scope } = useQueryScope()
  const [progress, setProgress] = useState<ImportCommitProgress>({ done: 0, total: 0 })

  const mutation = useMutation({
    mutationKey: importQueryKeys.commit(scope, kind),
    mutationFn: async (rows: ImportCommitRow<Kind>[]) => {
      const results: ImportCommitResult[] = []
      setProgress({ done: 0, total: rows.length })
      for (let start = 0; start < rows.length; start += importCommitMaxRows) {
        const batch = rows.slice(start, start + importCommitMaxRows)
        results.push(...(await importService.commit(kind, batch)))
        setProgress({ done: results.length, total: rows.length })
      }
      return results
    },
    onSettled: () =>
      Promise.all(
        importInvalidatedDomains[kind].map((domain) =>
          queryClient.invalidateQueries({ queryKey: queryDomainKeys[domain] }),
        ),
      ),
  })

  return { ...mutation, progress }
}
