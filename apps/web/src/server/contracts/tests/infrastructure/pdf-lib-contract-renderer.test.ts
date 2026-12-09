import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { buildContractTemplate } from '../../domain/contract-template'
import { PdfLibContractRenderer } from '../../infrastructure/pdf-lib-contract-renderer'
import { contractFixture } from '../fixtures/contract'

describe('PdfLibContractRenderer', () => {
  it('renders a valid PDF and paginates long contracts', async () => {
    const renderer = new PdfLibContractRenderer()
    const short = await renderer.render(buildContractTemplate(contractFixture()))
    expect(Buffer.from(short.slice(0, 5)).toString('ascii')).toBe('%PDF-')
    expect((await PDFDocument.load(short)).getPageCount()).toBe(1)

    const long = await renderer.render(
      buildContractTemplate(contractFixture({ notes: 'Cláusula adicional. '.repeat(600) })),
    )
    expect((await PDFDocument.load(long)).getPageCount()).toBeGreaterThan(1)
  })
})
