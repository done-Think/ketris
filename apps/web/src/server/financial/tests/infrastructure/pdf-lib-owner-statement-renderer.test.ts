import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { PdfLibOwnerStatementRenderer } from '../../infrastructure/pdf-lib-owner-statement-renderer'
import { ownerStatement, ownerStatementProperty } from '../fixtures/owner-statement'

const generatedAt = new Date('2026-12-17T19:30:00.000Z')
const renderer = new PdfLibOwnerStatementRenderer()

describe('PdfLibOwnerStatementRenderer', () => {
  it('renders an A4 PDF titled with the statement month', async () => {
    const bytes = await renderer.render({
      statement: ownerStatement(),
      locale: 'pt-BR',
      generatedAt,
    })
    const pdf = await PDFDocument.load(bytes)

    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    expect(pdf.getTitle()).toBe('Extrato do proprietário - dezembro de 2026')
    expect(pdf.getPageCount()).toBe(1)
    expect(pdf.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 })
  })

  it('uses the locale for the title', async () => {
    const bytes = await renderer.render({
      statement: ownerStatement(),
      locale: 'en-US',
      generatedAt,
    })

    expect((await PDFDocument.load(bytes)).getTitle()).toBe('Owner statement - December 2026')
  })

  it('breaks long statements into more pages', async () => {
    const properties = Array.from({ length: 12 }, (_, index) =>
      ownerStatementProperty({ propertyId: `property-${index}`, propertyTitle: `Imóvel ${index}` }),
    )
    const bytes = await renderer.render({
      statement: ownerStatement(properties),
      locale: 'pt-BR',
      generatedAt,
    })

    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1)
  })

  it('renders an empty month and text the standard font cannot encode', async () => {
    const empty = await renderer.render({
      statement: ownerStatement([]),
      locale: 'es-ES',
      generatedAt,
    })
    const emoji = await renderer.render({
      statement: ownerStatement([
        ownerStatementProperty({ propertyTitle: 'Casa 🏡 com nome muito longo '.repeat(8) }),
      ]),
      locale: 'pt-BR',
      generatedAt,
    })

    expect((await PDFDocument.load(empty)).getPageCount()).toBe(1)
    expect((await PDFDocument.load(emoji)).getPageCount()).toBe(1)
  })
})
