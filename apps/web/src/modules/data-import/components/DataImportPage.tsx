'use client'

import { Box, Stack, Tab, Tabs } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { DashboardPageHeader } from '@shared/components/layout'

import { importKinds, importPanelId, importTabId } from '../config/import-steps'
import { styles } from '../styles/data-import-page.styles'
import type { ImportKind } from '../types/data-import'
import { ImportStepPanel } from './ImportStepPanel'

export function DataImportPage() {
  const t = useTranslations('imports.page')
  const [activeKind, setActiveKind] = useState<ImportKind>('contacts')

  return (
    <Box sx={styles.page}>
      <Stack spacing={2.4}>
        <DashboardPageHeader title={t('title')} subtitle={t('subtitle')} />
        <Tabs
          value={activeKind}
          onChange={(_event, kind: ImportKind) => setActiveKind(kind)}
          sx={styles.tabs}
        >
          {importKinds.map((kind) => (
            <Tab
              key={kind}
              value={kind}
              id={importTabId(kind)}
              aria-controls={importPanelId(kind)}
              label={t(`steps.${kind}.label`)}
            />
          ))}
        </Tabs>
        {importKinds.map((kind) => (
          <ImportStepPanel key={kind} kind={kind} hidden={kind !== activeKind} />
        ))}
      </Stack>
    </Box>
  )
}
