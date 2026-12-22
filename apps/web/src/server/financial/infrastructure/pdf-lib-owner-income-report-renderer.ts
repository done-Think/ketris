import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

import { currencyOptions } from '@shared/config/currency'

import type { OwnerIncomeReportPdfRenderer } from '../application/ports/owner-income-report-pdf-renderer.port'
import { ownerIncomeReportLabels } from '../domain/owner-income-report-export'
import type { OwnerIncomeReportPdfInput } from '../types/owner-income-report'
import { encodable, fit, wrap } from './pdf-lib-text'

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 48
const LEADING = 14
const ROW = 16
const GUTTER = 24
const CELL_PADDING = 4
const ink = rgb(0.13, 0.15, 0.19)
const muted = rgb(0.42, 0.45, 0.5)
const rule = rgb(0.86, 0.87, 0.9)

export class PdfLibOwnerIncomeReportRenderer implements OwnerIncomeReportPdfRenderer {
  async render({ report, locale, generatedAt }: OwnerIncomeReportPdfInput): Promise<Uint8Array> {
    const labels = ownerIncomeReportLabels[locale]
    const money = new Intl.NumberFormat(locale, currencyOptions)
    const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
    const months = Array.from({ length: 12 }, (_, index) => {
      const name = monthName.format(new Date(Date.UTC(report.year, index, 1)))
      return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
    })
    const stamp = new Intl.DateTimeFormat(locale, {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(generatedAt)

    const pdf = await PDFDocument.create()
    pdf.setTitle(`${labels.title} - ${report.year}`)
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
    const amountLine = (label: string, value: number, size: number) => {
      ensure(LEADING)
      const text = encodable(money.format(value), bold)
      page.drawText(fit(label, bold, size, width * 0.7), {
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
    const monthTable = (values: number[]) => {
      const half = (width - GUTTER) / 2
      const rows = values.length / 2
      ensure(ROW * (rows + 1))
      const drawCell = (text: string, x: number, font: PDFFont, alignRight: boolean) => {
        const size = font === bold ? 8 : 9
        const value = fit(text, font, size, half / 2 - CELL_PADDING * 2)
        page.drawText(value, {
          x: alignRight
            ? x + half / 2 - CELL_PADDING - font.widthOfTextAtSize(value, size)
            : x + CELL_PADDING,
          y: y - 11,
          size,
          font,
          color: font === bold ? muted : ink,
        })
      }
      const columnsX = [MARGIN, MARGIN + half + GUTTER]
      for (const x of columnsX) {
        drawCell(labels.month, x, bold, false)
        drawCell(labels.received, x + half / 2, bold, true)
      }
      y -= ROW
      for (let row = 0; row < rows; row += 1) {
        columnsX.forEach((x, column) => {
          const index = column * rows + row
          drawCell(months[index], x, regular, false)
          drawCell(money.format(values[index]), x + half / 2, regular, true)
          page.drawLine({
            start: { x, y: y - ROW + 3 },
            end: { x: x + half, y: y - ROW + 3 },
            thickness: 0.5,
            color: rule,
          })
        })
        y -= ROW
      }
      y -= 6
    }

    write(labels.title, bold, 18, 2)
    write(`${labels.calendarYear} ${report.year}`, regular, 12, 0)
    if (report.ownerName) write(`${labels.owner}: ${report.ownerName}`, regular, 10, 0)
    write(`${labels.generatedAt} ${stamp}`, regular, 9, 4, muted)
    write(labels.basis, regular, 9, 10, muted)
    amountLine(labels.totalReceived, report.total, 11)
    amountLine(labels.administrationFees, report.administrationFees, 11)
    write(labels.administrationFeesNote, regular, 8, 8, muted)

    if (report.properties.length === 0) write(labels.empty, regular, 10)

    for (const property of report.properties) {
      ensure(LEADING * 5)
      separator(10)
      write(property.propertyTitle, bold, 12, 0)
      if (property.propertyAddress) write(property.propertyAddress, regular, 9, 0, muted)
      write(`${labels.managedBy} ${property.agencyName}`, regular, 9, 6, muted)

      for (const contract of property.contracts) {
        ensure(LEADING * 3 + ROW * 7)
        write(`${labels.contract} ${contract.contractCode}`, bold, 10, 0)
        for (const renter of contract.renters)
          write(`${labels.renters}: ${renter.name} (${renter.maskedDocument})`, regular, 9, 0)
        y -= 4
        monthTable(contract.months)
        if (property.contracts.length > 1) amountLine(labels.contractTotal, contract.total, 9)
      }

      amountLine(labels.propertyTotal, property.total, 10)
      y -= 8
    }

    return pdf.save()
  }
}
