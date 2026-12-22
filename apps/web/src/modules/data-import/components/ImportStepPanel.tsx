'use client'

import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined'
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined'
import { Alert, Button, LinearProgress, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { useApiErrorMessage } from '@shared/hooks/use-api-error-message'

import {
  importColumnsByKind,
  importCommitErrorCodes,
  importPanelId,
  importPreviewErrorCodes,
  importTabId,
} from '../config/import-steps'
import { useImportColumnLabels } from '../hooks/use-import-column-labels'
import { useImportCommit } from '../hooks/use-import-commit'
import { useImportPreview } from '../hooks/use-import-preview'
import { styles } from '../styles/data-import-page.styles'
import type { ImportStepPanelProps } from '../types/data-import'
import { csvText, downloadCsv } from '../utils/csv-file'
import { toCommitRows, toPreviewGridRows } from '../utils/preview-grid-rows'
import { ImportDropzone } from './ImportDropzone'
import { ImportPreviewGrid } from './ImportPreviewGrid'

export function ImportStepPanel({ kind, hidden }: ImportStepPanelProps) {
  const t = useTranslations('imports.page')
  const errorMessage = useApiErrorMessage()
  const columnLabels = useImportColumnLabels(kind)
  const preview = useImportPreview(kind)
  const commit = useImportCommit(kind)
  const commitMessages = useMemo(
    () =>
      Object.fromEntries(importCommitErrorCodes.map((code) => [code, t(`commitErrors.${code}`)])),
    [t],
  )
  const gridRows = useMemo(
    () =>
      preview.data
        ? toPreviewGridRows(
            kind,
            preview.data,
            commit.data ?? [],
            columnLabels,
            commitMessages,
            t('commitErrors.unknown'),
          )
        : [],
    [columnLabels, commit.data, commitMessages, kind, preview.data, t],
  )
  const commitRows = useMemo(() => toCommitRows(preview.data ?? []), [preview.data])
  const count = (status: string) => gridRows.filter((row) => row.status === status).length
  const errorRows = gridRows.filter((row) => row.status === 'invalid' || row.status === 'failed')
  const fileName = preview.variables?.name ?? ''
  const previewMessages = Object.fromEntries(
    importPreviewErrorCodes.map((code) => [code, t(`errors.${code}`)]),
  )

  const downloadTemplate = () =>
    downloadCsv(
      csvText([importColumnsByKind[kind].map((column) => columnLabels[column.key])]),
      t(`steps.${kind}.fileName`),
    )
  const downloadErrors = () =>
    downloadCsv(
      csvText([
        [t('grid.rowNumber'), t('grid.issues')],
        ...errorRows.map((row) => [String(row.rowNumber), row.issues.join(' | ')]),
      ]),
      t('errorsFileName', { fileName }),
    )
  const choose = (file: File) => {
    commit.reset()
    preview.mutate(file)
  }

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
        sx={styles.actionButton}
      >
        {t('template')}
      </Button>
      <ImportDropzone disabled={preview.isPending || commit.isPending} onFile={choose} />
      {preview.isError ? (
        <Alert severity="error">
          {errorMessage(preview.error, t('errors.previewFailed'), previewMessages)}
        </Alert>
      ) : null}
      {preview.data ? (
        <>
          <Typography sx={styles.summary}>
            {commit.data
              ? t('commitSummary', {
                  created: count('created'),
                  existing: count('existing'),
                  failed: count('failed'),
                  invalid: count('invalid'),
                })
              : t('summary', { fileName, ready: commitRows.length, invalid: count('invalid') })}
          </Typography>
          <Stack direction="row" spacing={1.5} useFlexGap sx={styles.actions}>
            {!commit.data ? (
              <Button
                variant="contained"
                startIcon={<UploadFileOutlinedIcon />}
                disabled={commitRows.length === 0 || commit.isPending}
                onClick={() => commit.mutate(commitRows)}
              >
                {t('import', { count: commitRows.length })}
              </Button>
            ) : null}
            {errorRows.length > 0 ? (
              <Button
                variant="outlined"
                startIcon={<DownloadOutlinedIcon />}
                disabled={commit.isPending}
                onClick={downloadErrors}
              >
                {t('downloadErrors')}
              </Button>
            ) : null}
          </Stack>
          {commit.isPending ? (
            <Stack spacing={0.8}>
              <LinearProgress
                variant="determinate"
                value={(commit.progress.done / Math.max(commit.progress.total, 1)) * 100}
              />
              <Typography variant="body2">
                {t('importing', { done: commit.progress.done, total: commit.progress.total })}
              </Typography>
            </Stack>
          ) : null}
          {commit.isError ? (
            <Alert severity="error">{errorMessage(commit.error, t('commitFailed'))}</Alert>
          ) : null}
          <ImportPreviewGrid rows={gridRows} />
        </>
      ) : null}
    </Stack>
  )
}
