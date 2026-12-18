'use client'

import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined'
import { Stack } from '@mui/material'
import { useTranslations } from 'next-intl'

import { DashboardHeaderActionButton } from '@shared/components/layout'

import { styles } from '../styles/financial-dashboard-header-actions.styles'
import type { OwnerStatementHeaderActionsProps } from '../types/owner-statement'
import { DashboardMonthSelector } from './DashboardMonthSelector'
import { OwnerIncomeReportButton } from './OwnerIncomeReportButton'

export function OwnerStatementHeaderActions({
  month,
  months,
  years,
  exportingFormat,
  downloadingReport,
  onMonthChange,
  onExport,
  onDownloadReport,
}: OwnerStatementHeaderActionsProps) {
  const t = useTranslations('charges.ownerStatement')

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.2} sx={styles.actions}>
      <DashboardMonthSelector value={month} options={months} onChange={onMonthChange} />
      <DashboardHeaderActionButton
        variant="outlined"
        startIcon={<FileDownloadOutlinedIcon sx={styles.icon} />}
        onClick={() => onExport('csv')}
        disabled={exportingFormat !== null}
      >
        {t('downloadCsv')}
      </DashboardHeaderActionButton>
      <DashboardHeaderActionButton
        startIcon={<PictureAsPdfOutlinedIcon sx={styles.icon} />}
        onClick={() => onExport('pdf')}
        disabled={exportingFormat !== null}
      >
        {t('downloadPdf')}
      </DashboardHeaderActionButton>
      <OwnerIncomeReportButton
        years={years}
        downloading={downloadingReport}
        onDownload={onDownloadReport}
      />
    </Stack>
  )
}
