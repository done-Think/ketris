import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'
import type { ContractPdfRenderer } from '../application/ports/contract-pdf-renderer.port'
import type { ContractTemplateDocument } from '../domain/contract-template'

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 56
const BODY_SIZE = 11
const roleLabels = { landlord: 'Locador', renter: 'Locatário', guarantor: 'Fiador' } as const
const LEADING = 16

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) <= width) line = candidate
    else {
      if (line) lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

export class PdfLibContractRenderer implements ContractPdfRenderer {
  async render(document: ContractTemplateDocument): Promise<Uint8Array> {
    const pdf = await PDFDocument.create()
    pdf.setTitle(`${document.title} ${document.code}`)
    pdf.setProducer('Ketris')
    const regular = await pdf.embedFont(StandardFonts.Helvetica)
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
    const width = PAGE.width - MARGIN * 2
    let page = pdf.addPage([PAGE.width, PAGE.height])
    let y = PAGE.height - MARGIN

    const ensure = (height: number) => {
      if (y - height >= MARGIN) return
      page = pdf.addPage([PAGE.width, PAGE.height])
      y = PAGE.height - MARGIN
    }
    const write = (text: string, font: PDFFont, size: number, gap = 0) => {
      for (const line of wrap(text, font, size, width)) {
        ensure(LEADING)
        page.drawText(line, { x: MARGIN, y: y - size, size, font, color: rgb(0.13, 0.15, 0.19) })
        y -= LEADING
      }
      y -= gap
    }

    write(document.title, bold, 15, 2)
    write(`Contrato nº ${document.code}`, regular, 10, 10)
    for (const paragraph of document.intro) write(paragraph, regular, BODY_SIZE, 8)
    for (const section of document.sections) {
      ensure(LEADING * 3)
      write(section.heading, bold, BODY_SIZE, 2)
      for (const paragraph of section.paragraphs) write(paragraph, regular, BODY_SIZE, 6)
      y -= 4
    }
    y -= 12
    ensure(LEADING * 6)
    write(
      'E, por estarem justas e contratadas, as partes assinam este instrumento.',
      regular,
      10,
      18,
    )
    for (const signature of document.signatures) {
      ensure(60)
      page.drawLine({
        start: { x: MARGIN, y: y - 20 },
        end: { x: MARGIN + 260, y: y - 20 },
        thickness: 0.6,
        color: rgb(0.3, 0.3, 0.3),
      })
      y -= 24
      write(`${roleLabels[signature.role]}: ${signature.name}`, bold, 10)
      write(`CPF ${signature.document}`, regular, 10, 14)
    }
    return pdf.save()
  }
}
