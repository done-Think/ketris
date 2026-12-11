'use client'

import { Chip, Stack, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { enUS, esES, ptBR } from '@mui/x-data-grid/locales'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { importPreviewPageSizes } from '../config/import-steps'
import { styles } from '../styles/import-preview-grid.styles'
import type { ImportPreviewGridProps, ImportPreviewGridRow } from '../types/data-import'

export function ImportPreviewGrid({ rows }: ImportPreviewGridProps) {
  const t = useTranslations('imports.page.grid')
  const locale = useLocale()
  const gridLocale = locale === 'en-US' ? enUS : locale === 'es-ES' ? esES : ptBR
  const columns = useMemo<GridColDef<ImportPreviewGridRow>[]>(
    () => [
      { field: 'rowNumber', headerName: t('rowNumber'), width: 90, type: 'number' },
      {
        field: 'ready',
        headerName: t('status'),
        width: 130,
        renderCell: ({ row }) => (
          <Chip
            size="small"
            color={row.ready ? 'success' : 'error'}
            label={t(row.ready ? 'ready' : 'invalid')}
          />
        ),
      },
      {
        field: 'record',
        headerName: t('record'),
        flex: 1,
        minWidth: 200,
        renderCell: ({ row }) => <Typography sx={styles.record}>{row.record}</Typography>,
      },
      {
        field: 'issues',
        headerName: t('issues'),
        flex: 1.4,
        minWidth: 240,
        sortable: false,
        renderCell: ({ row }) => (
          <Stack spacing={0.3} sx={styles.issues}>
            {row.issues.map((issue) => (
              <Typography key={issue} sx={styles.issue}>
                {issue}
              </Typography>
            ))}
          </Stack>
        ),
      },
    ],
    [t],
  )

  return (
    <DataGrid
      rows={rows}
      columns={columns}
      autoHeight
      getRowHeight={() => 'auto'}
      disableRowSelectionOnClick
      pageSizeOptions={importPreviewPageSizes}
      initialState={{ pagination: { paginationModel: { pageSize: importPreviewPageSizes[0] } } }}
      localeText={{
        ...gridLocale.components.MuiDataGrid.defaultProps.localeText,
        noRowsLabel: t('noRows'),
      }}
      sx={styles.grid}
    />
  )
}
