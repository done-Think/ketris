'use client'

import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import { Menu, MenuItem } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { DashboardHeaderActionButton } from '@shared/components/layout'

import { getMonthOptionStyles, styles } from '../styles/dashboard-month-selector.styles'
import type { OwnerIncomeReportButtonProps } from '../types/owner-statement'

export function OwnerIncomeReportButton({
  years,
  downloading,
  onDownload,
}: OwnerIncomeReportButtonProps) {
  const t = useTranslations('charges.ownerStatement')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  return (
    <>
      <DashboardHeaderActionButton
        variant="outlined"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        startIcon={<ReceiptLongOutlinedIcon sx={styles.icon} />}
        onClick={(event) => setAnchor(event.currentTarget)}
        disabled={downloading}
      >
        {t('incomeReport')}
      </DashboardHeaderActionButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { sx: styles.paper } }}
      >
        {years.map((year) => (
          <MenuItem
            key={year}
            onClick={() => {
              onDownload(year)
              setAnchor(null)
            }}
            sx={getMonthOptionStyles(false)}
          >
            {t('incomeReportYear', { year: String(year) })}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
