import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'

import { ActionTextLink } from '@shared/components/ui/ActionTextLink'

import { apiStatusToUi } from '../config/charge-status'
import { useFinancialFormat } from '../hooks/use-financial-format'
import { styles } from '../styles/owner-statement.styles'
import type {
  OwnerStatementOpenTableProps,
  OwnerStatementReceivedTableProps,
} from '../types/owner-statement'
import { ChargeStatusChip } from './ChargeStatusChip'

const chargeHref = (id: string) => ({
  pathname: '/dashboard/finance/charges/[id]' as const,
  params: { id },
})

export function OwnerStatementReceivedTable({ received }: OwnerStatementReceivedTableProps) {
  const t = useTranslations('charges.ownerStatement')
  const format = useFinancialFormat()

  return (
    <Box sx={styles.section}>
      <Typography component="h3" sx={styles.sectionTitle}>
        {t('receivedTitle')}
      </Typography>
      {received.length === 0 ? (
        <Typography sx={styles.empty}>{t('noReceived')}</Typography>
      ) : (
        <Box sx={styles.tableContainer}>
          <Table size="small" sx={styles.table}>
            <TableHead>
              <TableRow>
                <TableCell>{t('columns.code')}</TableCell>
                <TableCell>{t('columns.dueDate')}</TableCell>
                <TableCell>{t('columns.paidAt')}</TableCell>
                <TableCell sx={styles.amount}>{t('columns.rent')}</TableCell>
                <TableCell sx={styles.amount}>{t('columns.lateFees')}</TableCell>
                <TableCell sx={styles.amount}>{t('columns.received')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {received.map((charge) => (
                <TableRow key={charge.chargeId}>
                  <TableCell>
                    <ActionTextLink href={chargeHref(charge.chargeId)}>
                      {charge.code}
                    </ActionTextLink>
                  </TableCell>
                  <TableCell sx={styles.date}>{format.date(charge.dueDate)}</TableCell>
                  <TableCell sx={styles.date}>{format.date(charge.paidAt)}</TableCell>
                  <TableCell sx={styles.amount}>{format.currency(charge.rent)}</TableCell>
                  <TableCell sx={styles.amount}>{format.currency(charge.lateFees)}</TableCell>
                  <TableCell sx={styles.amount}>{format.currency(charge.received)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Box>
  )
}

export function OwnerStatementOpenTable({ open }: OwnerStatementOpenTableProps) {
  const t = useTranslations('charges.ownerStatement')
  const format = useFinancialFormat()

  return (
    <Box sx={styles.section}>
      <Typography component="h3" sx={styles.sectionTitle}>
        {t('openTitle')}
      </Typography>
      {open.length === 0 ? (
        <Typography sx={styles.empty}>{t('noOpen')}</Typography>
      ) : (
        <Box sx={styles.tableContainer}>
          <Table size="small" sx={styles.table}>
            <TableHead>
              <TableRow>
                <TableCell>{t('columns.code')}</TableCell>
                <TableCell>{t('columns.dueDate')}</TableCell>
                <TableCell>{t('columns.status')}</TableCell>
                <TableCell sx={styles.amount}>{t('columns.amount')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {open.map((charge) => (
                <TableRow key={charge.chargeId}>
                  <TableCell>
                    <ActionTextLink href={chargeHref(charge.chargeId)}>
                      {charge.code}
                    </ActionTextLink>
                  </TableCell>
                  <TableCell sx={styles.date}>{format.date(charge.dueDate)}</TableCell>
                  <TableCell>
                    <ChargeStatusChip status={apiStatusToUi[charge.status]} />
                  </TableCell>
                  <TableCell sx={styles.amount}>{format.currency(charge.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Box>
  )
}
