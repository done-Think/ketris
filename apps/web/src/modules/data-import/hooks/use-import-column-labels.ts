import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { importColumnsByKind } from '../config/import-steps'
import type { ImportKind } from '../types/data-import'

export function useImportColumnLabels(kind: ImportKind): Record<string, string> {
  const t = useTranslations('imports.columns')

  return useMemo(() => {
    const labels = {
      contacts: importColumnsByKind.contacts.map(
        (column) => [column.key, t(`contacts.${column.key}`)] as const,
      ),
      properties: importColumnsByKind.properties.map(
        (column) => [column.key, t(`properties.${column.key}`)] as const,
      ),
      contracts: importColumnsByKind.contracts.map(
        (column) => [column.key, t(`contracts.${column.key}`)] as const,
      ),
    }
    return Object.fromEntries(labels[kind])
  }, [kind, t])
}
