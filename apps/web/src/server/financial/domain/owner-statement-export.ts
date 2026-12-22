import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { ChargeExportLocale } from '../types/charge'
import type {
  OwnerStatement,
  OwnerStatementExportFormat,
  OwnerStatementLabels,
} from '../types/owner-statement'
import { amount, cell, date, statuses } from './charge-export'

export const ownerStatementLabels: Record<ChargeExportLocale, OwnerStatementLabels> = {
  'pt-BR': {
    title: 'Extrato do proprietário',
    generatedAt: 'Gerado em',
    totals: {
      received: 'Recebido no mês',
      lateFees: 'Multa e juros recebidos',
      open: 'Em aberto no mês',
    },
    managedBy: 'Administrado por',
    contracts: 'Contratos',
    receivedTitle: 'Recebido',
    openTitle: 'Em aberto',
    noReceived: 'Nenhum pagamento neste mês.',
    noOpen: 'Nada em aberto neste mês.',
    propertyTotal: 'Total recebido no imóvel',
    empty: 'Nenhum imóvel neste mês.',
    columns: {
      property: 'Imóvel',
      contract: 'Contrato',
      code: 'Cobrança',
      status: 'Situação',
      dueDate: 'Vencimento',
      paidAt: 'Pagamento',
      rent: 'Aluguel',
      lateFees: 'Multa e juros',
      received: 'Recebido',
      amount: 'Valor',
    },
  },
  'en-US': {
    title: 'Owner statement',
    generatedAt: 'Generated on',
    totals: {
      received: 'Received in the month',
      lateFees: 'Late fees and interest received',
      open: 'Open in the month',
    },
    managedBy: 'Managed by',
    contracts: 'Contracts',
    receivedTitle: 'Received',
    openTitle: 'Open',
    noReceived: 'No payments in this month.',
    noOpen: 'Nothing open in this month.',
    propertyTotal: 'Total received for the property',
    empty: 'No properties in this month.',
    columns: {
      property: 'Property',
      contract: 'Contract',
      code: 'Charge',
      status: 'Status',
      dueDate: 'Due date',
      paidAt: 'Payment',
      rent: 'Rent',
      lateFees: 'Late fees and interest',
      received: 'Received',
      amount: 'Amount',
    },
  },
  'es-ES': {
    title: 'Extracto del propietario',
    generatedAt: 'Generado el',
    totals: {
      received: 'Recibido en el mes',
      lateFees: 'Multa e intereses recibidos',
      open: 'Pendiente en el mes',
    },
    managedBy: 'Administrado por',
    contracts: 'Contratos',
    receivedTitle: 'Recibido',
    openTitle: 'Pendiente',
    noReceived: 'Ningún pago en este mes.',
    noOpen: 'Nada pendiente en este mes.',
    propertyTotal: 'Total recibido del inmueble',
    empty: 'Ningún inmueble en este mes.',
    columns: {
      property: 'Inmueble',
      contract: 'Contrato',
      code: 'Cobro',
      status: 'Estado',
      dueDate: 'Vencimiento',
      paidAt: 'Pago',
      rent: 'Alquiler',
      lateFees: 'Multa e intereses',
      received: 'Recibido',
      amount: 'Importe',
    },
  },
}

export function ownerStatementToCsv(statement: OwnerStatement, locale: ChargeExportLocale): string {
  const { columns } = ownerStatementLabels[locale]
  const header = [
    columns.property,
    columns.contract,
    columns.code,
    columns.status,
    columns.dueDate,
    columns.paidAt,
    columns.rent,
    columns.lateFees,
    columns.received,
  ]
  const lines = statement.properties.flatMap((property) => [
    ...property.received.map((charge) =>
      [
        cell(property.propertyTitle),
        cell(charge.contractCode),
        cell(charge.code),
        cell(statuses[locale].PAID),
        date(charge.dueDate),
        date(charge.paidAt),
        amount(charge.rent),
        amount(charge.lateFees),
        amount(charge.received),
      ].join(';'),
    ),
    ...property.open.map((charge) =>
      [
        cell(property.propertyTitle),
        cell(charge.contractCode),
        cell(charge.code),
        cell(statuses[locale][charge.status]),
        date(charge.dueDate),
        '',
        amount(charge.amount),
        '',
        '',
      ].join(';'),
    ),
  ])

  return `﻿${[header.map(cell).join(';'), ...lines].join('\r\n')}\r\n`
}

export function ownerStatementFileName(
  month: CalendarMonth,
  format: OwnerStatementExportFormat,
): string {
  return `extrato-proprietario-${month.year}-${String(month.month + 1).padStart(2, '0')}.${format}`
}
