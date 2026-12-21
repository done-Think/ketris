'use client'

import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined'
import { Alert, Button, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { useApiErrorMessage } from '@shared/hooks/use-api-error-message'

import {
  importColumnsByKind,
  importPanelId,
  importPreviewErrorCodes,
  importTabId,
} from '../config/import-steps'
import { useImportColumnLabels } from '../hooks/use-import-column-labels'
import { useImportPreview } from '../hooks/use-import-preview'
import { styles } from '../styles/data-import-page.styles'
import type { ImportStepPanelProps } from '../types/data-import'
import { csvText, downloadCsv } from '../utils/csv-file'
import { toPreviewGridRows } from '../utils/preview-grid-rows'
import { ImportDropzone } from './ImportDropzone'
import { ImportPreviewGrid } from './ImportPreviewGrid'

export function ImportStepPanel({ kind, hidden }: ImportStepPanelProps) {
  const t = useTranslations('imports.page')
  const errorMessage = useApiErrorMessage()
  const columnLabels = useImportColumnLabels(kind)
  const preview = useImportPreview(kind)
  const gridRows = useMemo(
    () => (preview.data ? toPreviewGridRows(kind, preview.data, columnLabels) : []),
    [columnLabels, kind, preview.data],
  )
  const ready = gridRows.filter((row) => row.ready).length
  const messagesByCode = Object.fromEntries(
    importPreviewErrorCodes.map((code) => [code, t(`errors.${code}`)]),
  )

  const downloadTemplate = () =>
    downloadCsv(
      csvText([importColumnsByKind[kind].map((column) => columnLabels[column.key])]),
      t(`steps.${kind}.fileName`),
    )

  return (
    <Stack
      spacing={2}
      hidden={hidden}
      role="tabpanel"
      id={importPanelId(kind)}
      aria-labelledby={importTabId(kind)}
      sx={styles.panel}
    >
      <Typography sx={styles.description}>{t(`steps.${kind}.description`)}</Typography>
      <Button
        variant="outlined"
        startIcon={<DownloadOutlinedIcon />}
        onClick={downloadTemplate}
        sx={styles.templateButton}
      >
        {t('template')}
      </Button>
      <ImportDropzone disabled={preview.isPending} onFile={(file) => preview.mutate(file)} />
      {preview.isError ? (
        <Alert severity="error">
          {errorMessage(preview.error, t('errors.previewFailed'), messagesByCode)}
        </Alert>
      ) : null}
      {preview.data ? (
        <>
          <Typography sx={styles.summary}>
            {t('summary', {
              fileName: preview.variables?.name ?? '',
              ready,
              invalid: gridRows.length - ready,
            })}
          </Typography>
          <ImportPreviewGrid rows={gridRows} />
        </>
      ) : null}
    </Stack>
  )
}
