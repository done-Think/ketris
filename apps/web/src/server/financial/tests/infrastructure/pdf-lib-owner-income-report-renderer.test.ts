import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { PdfLibOwnerIncomeReportRenderer } from '../../infrastructure/pdf-lib-owner-income-report-renderer'
import type { OwnerIncomeReport, OwnerIncomeReportProperty } from '../../types/owner-income-report'

const generatedAt = new Date('2026-12-17T19:30:00.000Z')
const renderer = new PdfLibOwnerIncomeReportRenderer()
const months = [3000, 0, 3065.37, 0, 0, 0, 0, 0, 0, 0, 0, 3000]

function property(index: number): OwnerIncomeReportProperty {
  return {
    propertyId: `property-${index}`,
    propertyTitle: `Imóvel ${index} 🏡`,
    propertyAddress: 'Rua A, Centro, São Paulo',
    agencyName: 'Imobiliária Parceira',
    contracts: [
      {
        contractId: `contract-${index}`,
        contractCode: `CTR-${index}`,
        renters: [{ name: 'Lia', maskedDocument: '***.***.***-11' }],
        months,
        total: 9065.37,
      },
    ],
    months,
    total: 9065.37,
  }
}

function report(properties: OwnerIncomeReportProperty[]): OwnerIncomeReport {
  return {
    year: 2026,
    ownerName: 'Paula',
    properties,
    months,
    total: 9065.37 * properties.length,
    administrationFees: 0,
  }
}

describe('PdfLibOwnerIncomeReportRenderer', () => {
  it('renders an A4 PDF titled with the calendar year in the asked language', async () => {
    const portuguese = await renderer.render({
      report: report([property(1)]),
      locale: 'pt-BR',
      generatedAt,
    })
    const english = await renderer.render({
      report: report([property(1)]),
      locale: 'en-US',
      generatedAt,
    })
    const pdf = await PDFDocument.load(portuguese)

    expect(new TextDecoder().decode(portuguese.slice(0, 5))).toBe('%PDF-')
    expect(pdf.getTitle()).toBe('Informe de rendimentos de aluguel - 2026')
    expect(pdf.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 })
    expect((await PDFDocument.load(english)).getTitle()).toBe('Rental income report - 2026')
  })

  it('breaks many properties into more pages and renders an empty year', async () => {
    const many = await renderer.render({
      report: report(Array.from({ length: 8 }, (_, index) => property(index))),
      locale: 'es-ES',
      generatedAt,
    })
    const empty = await renderer.render({ report: report([]), locale: 'pt-BR', generatedAt })

    expect((await PDFDocument.load(many)).getPageCount()).toBeGreaterThan(1)
    expect((await PDFDocument.load(empty)).getPageCount()).toBe(1)
  })
})
