import { Box, Divider, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'

import { ActionTextLink } from '@shared/components/ui/ActionTextLink'

import { useFinancialFormat } from '../hooks/use-financial-format'
import { styles } from '../styles/owner-statement.styles'
import type { OwnerStatementPropertyCardProps } from '../types/owner-statement'
import { OwnerStatementOpenTable, OwnerStatementReceivedTable } from './OwnerStatementTables'

export function OwnerStatementPropertyCard({ property }: OwnerStatementPropertyCardProps) {
  const t = useTranslations('charges.ownerStatement')
  const format = useFinancialFormat()

  return (
    <Box component="section" sx={styles.card} aria-label={property.propertyTitle}>
      <Box sx={styles.cardHeader}>
        <Box sx={styles.titleBlock}>
          <Typography component="h2" sx={styles.title}>
            {property.propertyTitle}
          </Typography>
          {property.propertyAddress ? (
            <Typography sx={styles.muted}>{property.propertyAddress}</Typography>
          ) : null}
          <Typography sx={styles.muted}>
            {t('managedBy', { agency: property.agencyName })}
          </Typography>
        </Box>
        <Box sx={styles.links}>
          {property.contracts.map((contract) => (
            <ActionTextLink
              key={contract.id}
              href={{ pathname: '/dashboard/contracts/[id]', params: { id: contract.id } }}
            >
              {t('contract', { code: contract.code })}
            </ActionTextLink>
          ))}
          <ActionTextLink href="/dashboard/maintenance">{t('seeTickets')}</ActionTextLink>
        </Box>
      </Box>
      <Divider sx={styles.divider} />
      <OwnerStatementReceivedTable received={property.received} />
      <OwnerStatementOpenTable open={property.open} />
      <Box sx={styles.total}>
        <span>{t('propertyTotal')}</span>
        <span>{format.currency(property.totals.received)}</span>
      </Box>
    </Box>
  )
}
