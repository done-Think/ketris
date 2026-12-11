'use client'

import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from '@mui/material'
import { useFormatter, useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'
import { useState } from 'react'

import { formatCurrency } from '@shared/lib/utils/format'
import { extractErrorMessage } from '@shared/utils/error-message'

import { useMarkInvoicePaid, useTenantInvoices } from '../hooks/use-tenants'
import type { ApiPlatformInvoice, TenantInvoicesCardProps } from '../types/platform-invoice'
import { styles } from '../styles/tenant-invoices-card.styles'

function invoiceState(invoice: ApiPlatformInvoice) {
  if (invoice.status === 'PAID') return 'PAID'
  return invoice.overdue ? 'OVERDUE' : 'OPEN'
}

const stateColor = { PAID: 'success', OVERDUE: 'error', OPEN: 'default' } as const

export function TenantInvoicesCard({ tenantId, canManage }: TenantInvoicesCardProps) {
  const t = useTranslations('platform.tenant.invoices')
  const format = useFormatter()
  const { enqueueSnackbar } = useSnackbar()
  const invoicesQuery = useTenantInvoices(tenantId, true)
  const markPaid = useMarkInvoicePaid()
  const [confirming, setConfirming] = useState<ApiPlatformInvoice | null>(null)
  const money = (value: number) => formatCurrency(value, format.number)
  const monthOf = (invoice: ApiPlatformInvoice) =>
    format.dateTime(new Date(invoice.referenceMonth), {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
  const calendarDay = (value: string) =>
    format.dateTime(new Date(value), { dateStyle: 'short', timeZone: 'UTC' })

  async function confirmPayment(invoice: ApiPlatformInvoice) {
    try {
      await markPaid.mutateAsync({ tenantId, invoiceId: invoice.id })
      enqueueSnackbar(t('paidSuccess'), { variant: 'success' })
    } catch (error) {
      enqueueSnackbar(
        extractErrorMessage(error, t('paidError'), {
          FORBIDDEN: t('errors.forbidden'),
          PLATFORM_INVOICE_ALREADY_PAID: t('errors.alreadyPaid'),
          PLATFORM_INVOICE_NOT_FOUND: t('errors.notFound'),
        }),
        { variant: 'error' },
      )
    } finally {
      setConfirming(null)
    }
  }

  return (
    <Card
      component="section"
      aria-labelledby="tenant-invoices-title"
      variant="outlined"
      sx={styles.card}
    >
      <Typography id="tenant-invoices-title" component="h2" sx={styles.title}>
        {t('title')}
      </Typography>
      <Divider sx={styles.divider} />
      {invoicesQuery.isPending ? (
        <Stack alignItems="center" sx={styles.message}>
          <CircularProgress size={22} />
        </Stack>
      ) : invoicesQuery.isError ? (
        <Typography sx={styles.message}>{t('loadError')}</Typography>
      ) : invoicesQuery.data.length === 0 ? (
        <Typography sx={styles.message}>{t('empty')}</Typography>
      ) : (
        <Box component="ul" sx={styles.list}>
          {invoicesQuery.data.map((invoice) => {
            const state = invoiceState(invoice)

            return (
              <Box component="li" key={invoice.id} sx={styles.item}>
                <Box>
                  <Typography sx={styles.month}>{monthOf(invoice)}</Typography>
                  <Typography sx={styles.detail}>
                    {invoice.status === 'PAID' && invoice.paidAt
                      ? t('paidOn', {
                          date: format.dateTime(new Date(invoice.paidAt), 'short'),
                          name: invoice.paidByName ?? '—',
                        })
                      : t('dueOn', { date: calendarDay(invoice.dueDate) })}
                  </Typography>
                </Box>
                <Stack alignItems="flex-end" spacing={0.6}>
                  <Typography sx={styles.total}>{money(invoice.total)}</Typography>
                  <Chip size="small" color={stateColor[state]} label={t('status', { state })} />
                </Stack>
                {canManage && invoice.status === 'OPEN' ? (
                  <Box sx={styles.actions}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="secondary"
                      onClick={() => setConfirming(invoice)}
                    >
                      {t('markPaid')}
                    </Button>
                  </Box>
                ) : null}
              </Box>
            )
          })}
        </Box>
      )}
      {confirming ? (
        <Dialog open onClose={() => !markPaid.isPending && setConfirming(null)} maxWidth="xs">
          <DialogTitle>{t('confirmTitle', { month: monthOf(confirming) })}</DialogTitle>
          <DialogContent>
            <Typography sx={styles.detail}>{t('confirmDescription')}</Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setConfirming(null)} disabled={markPaid.isPending}>
              {t('cancel')}
            </Button>
            <Button
              variant="contained"
              onClick={() => confirmPayment(confirming)}
              disabled={markPaid.isPending}
            >
              {t('confirm')}
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Card>
  )
}
