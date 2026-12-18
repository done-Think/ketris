import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

import { currencyOptions } from '@shared/config/currency'

import type { OwnerStatementPdfRenderer } from '../application/ports/owner-statement-pdf-renderer.port'
import { statuses } from '../domain/charge-export'
import { ownerStatementLabels } from '../domain/owner-statement-export'
import type { OwnerStatementPdfColumn, OwnerStatementPdfInput } from '../types/owner-statement'
import { encodable, fit, wrap } from './pdf-lib-text'

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 48
const LEADING = 14
const ROW = 18
const CELL_PADDING = 4
const ink = rgb(0.13, 0.15, 0.19)
const muted = rgb(0.42, 0.45, 0.5)
const rule = rgb(0.86, 0.87, 0.9)

export class PdfLibOwnerStatementRenderer implements OwnerStatementPdfRenderer {
  async render({ statement, locale, generatedAt }: OwnerStatementPdfInput): Promise<Uint8Array> {
    const labels = ownerStatementLabels[locale]
    const money = new Intl.NumberFormat(locale, currencyOptions)
    const day = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    })
    const monthLabel = new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(statement.month.year, statement.month.month, 1)))
    const stamp = new Intl.DateTimeFormat(locale, {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(generatedAt)

    const pdf = await PDFDocument.create()
    pdf.setTitle(`${labels.title} - ${monthLabel}`)
    pdf.setProducer('Ketris')
    const regular = await pdf.embedFont(StandardFonts.Helvetica)
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
    const width = PAGE.width - MARGIN * 2
    let page: PDFPage = pdf.addPage([PAGE.width, PAGE.height])
    let y = PAGE.height - MARGIN

    const ensure = (height: number) => {
      if (y - height >= MARGIN) return
      page = pdf.addPage([PAGE.width, PAGE.height])
      y = PAGE.height - MARGIN
    }
    const write = (text: string, font: PDFFont, size: number, gap = 0, color = ink) => {
      for (const line of wrap(text, font, size, width)) {
        ensure(LEADING)
        page.drawText(line, { x: MARGIN, y: y - size, size, font, color })
        y -= Math.max(LEADING, size + 4)
      }
      y -= gap
    }
    const separator = (gap: number) => {
      page.drawLine({
        start: { x: MARGIN, y },
        end: { x: PAGE.width - MARGIN, y },
        thickness: 0.6,
        color: rule,
      })
      y -= gap
    }
    const row = (columns: OwnerStatementPdfColumn[], values: string[], font: PDFFont) => {
      ensure(ROW)
      let x = MARGIN
      columns.forEach((column, index) => {
        const cellWidth = width * column.share
        const size = font === bold ? 8 : 9
        const text = fit(values[index] ?? '', font, size, cellWidth - CELL_PADDING * 2)
        const textX = column.alignRight
          ? x + cellWidth - CELL_PADDING - font.widthOfTextAtSize(text, size)
          : x + CELL_PADDING
        page.drawText(text, { x: textX, y: y - 12, size, font, color: font === bold ? muted : ink })
        x += cellWidth
      })
      y -= ROW
      separator(0)
    }
    const amountLine = (label: string, value: number, size: number) => {
      ensure(LEADING)
      const text = encodable(money.format(value), bold)
      page.drawText(encodable(label, bold), {
        x: MARGIN,
        y: y - size,
        size,
        font: bold,
        color: ink,
      })
      page.drawText(text, {
        x: PAGE.width - MARGIN - bold.widthOfTextAtSize(text, size),
        y: y - size,
        size,
        font: bold,
        color: ink,
      })
      y -= LEADING + 2
    }

    write(labels.title, bold, 18, 2)
    write(monthLabel, regular, 12, 0)
    write(`${labels.generatedAt} ${stamp}`, regular, 9, 10, muted)
    amountLine(labels.totals.received, statement.totals.received, 11)
    amountLine(labels.totals.lateFees, statement.totals.lateFees, 11)
    amountLine(labels.totals.open, statement.totals.open, 11)
    y -= 8

    if (statement.properties.length === 0) write(labels.empty, regular, 10)

    const receivedColumns: OwnerStatementPdfColumn[] = [
      { label: labels.columns.code, share: 0.2 },
      { label: labels.columns.dueDate, share: 0.15 },
      { label: labels.columns.paidAt, share: 0.15 },
      { label: labels.columns.rent, share: 0.16, alignRight: true },
      { label: labels.columns.lateFees, share: 0.17, alignRight: true },
      { label: labels.columns.received, share: 0.17, alignRight: true },
    ]
    const openColumns: OwnerStatementPdfColumn[] = [
      { label: labels.columns.code, share: 0.3 },
      { label: labels.columns.dueDate, share: 0.2 },
      { label: labels.columns.status, share: 0.25 },
      { label: labels.columns.amount, share: 0.25, alignRight: true },
    ]
    const openStatusLabels = statuses[locale]

    for (const property of statement.properties) {
      ensure(LEADING * 6)
      separator(10)
      write(property.propertyTitle, bold, 12, 0)
      if (property.propertyAddress) write(property.propertyAddress, regular, 9, 0, muted)
      write(`${labels.managedBy} ${property.agencyName}`, regular, 9, 0, muted)
      if (property.contracts.length > 0)
        write(
          `${labels.contracts}: ${property.contracts.map((contract) => contract.code).join(', ')}`,
          regular,
          9,
          0,
          muted,
        )
      y -= 6

      write(labels.receivedTitle, bold, 10, 2)
      if (property.received.length === 0) write(labels.noReceived, regular, 9, 4, muted)
      else {
        row(
          receivedColumns,
          receivedColumns.map((column) => column.label),
          bold,
        )
        for (const charge of property.received)
          row(
            receivedColumns,
            [
              charge.code,
              day.format(charge.dueDate),
              day.format(charge.paidAt),
              money.format(charge.rent),
              money.format(charge.lateFees),
              money.format(charge.received),
            ],
            regular,
          )
        y -= 8
      }

      write(labels.openTitle, bold, 10, 2)
      if (property.open.length === 0) write(labels.noOpen, regular, 9, 4, muted)
      else {
        row(
          openColumns,
          openColumns.map((column) => column.label),
          bold,
        )
        for (const charge of property.open)
          row(
            openColumns,
            [
              charge.code,
              day.format(charge.dueDate),
              openStatusLabels[charge.status],
              money.format(charge.amount),
            ],
            regular,
          )
        y -= 8
      }

      amountLine(labels.propertyTotal, property.totals.received, 10)
      y -= 10
    }

    return pdf.save()
  }
}
