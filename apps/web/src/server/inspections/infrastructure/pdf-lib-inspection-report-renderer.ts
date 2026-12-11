import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import sharp from 'sharp'
import type {
  InspectionReportInput,
  InspectionReportRenderer,
} from '../application/ports/inspection-report-renderer.port'
import type { InspectionItemCondition } from '../types/inspection'

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 48
const LEADING = 14
const THUMB = 110

const conditionLabels: Record<InspectionItemCondition, string> = {
  EXCELLENT: 'Ótimo',
  GOOD: 'Bom',
  FAIR: 'Regular',
  POOR: 'Ruim',
  DAMAGED: 'Danificado',
}

const differenceLabels = {
  WORSENED: 'Piorou',
  IMPROVED: 'Melhorou',
  NEW: 'Item novo na saída',
  MISSING: 'Item não encontrado na saída',
} as const

// Helvetica (WinAnsi) não codifica tudo: troca o que não cabe por "?" em vez de quebrar o PDF.
function safe(text: string, font: PDFFont): string {
  let out = ''
  for (const char of text.replace(/\s+/g, ' ')) {
    try {
      font.encodeText(char)
      out += char
    } catch {
      out += '?'
    }
  }
  return out
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of safe(text, font).split(' ').filter(Boolean)) {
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

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(date)
}

export class PdfLibInspectionReportRenderer implements InspectionReportRenderer {
  async render(input: InspectionReportInput): Promise<Uint8Array> {
    const { inspection } = input
    const pdf = await PDFDocument.create()
    const kindLabel = inspection.kind === 'ENTRY' ? 'entrada' : 'saída'
    pdf.setTitle(`Laudo de vistoria de ${kindLabel} ${input.contractCode}`)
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
    const write = (
      text: string,
      font: PDFFont,
      size: number,
      gap = 0,
      color = rgb(0.13, 0.15, 0.19),
    ) => {
      for (const line of wrap(text, font, size, width)) {
        ensure(LEADING)
        page.drawText(line, { x: MARGIN, y: y - size, size, font, color })
        y -= LEADING
      }
      y -= gap
    }

    write(`Laudo de vistoria de ${kindLabel}`, bold, 16, 2)
    write(`Contrato nº ${input.contractCode} - ${input.propertyTitle}`, regular, 10, 2)
    write(`Gerado em ${formatDate(input.generatedAt)}`, regular, 9, 10)
    if (inspection.notes) write(`Observações gerais: ${inspection.notes}`, regular, 10, 10)

    if (input.differences) {
      write('Comparação com a vistoria de entrada', bold, 12, 4)
      if (input.differences.length === 0)
        write('Nenhuma diferença encontrada em relação à entrada.', regular, 10, 10)
      for (const difference of input.differences) {
        const entry = difference.entryCondition ? conditionLabels[difference.entryCondition] : '-'
        const exit = difference.exitCondition ? conditionLabels[difference.exitCondition] : '-'
        write(
          `${difference.room} / ${difference.name}: ${differenceLabels[difference.kind]} (entrada: ${entry}; saída: ${exit})`,
          regular,
          10,
          2,
          rgb(0.72, 0.1, 0.1),
        )
      }
      y -= 10
    }

    const rooms = [...new Set(inspection.items.map((item) => item.room))]
    for (const room of rooms) {
      ensure(LEADING * 3)
      write(room, bold, 12, 4)
      for (const item of inspection.items.filter((entry) => entry.room === room)) {
        ensure(LEADING * 3)
        write(`${item.name}: ${conditionLabels[item.condition]}`, bold, 10, 0)
        if (item.notes) write(item.notes, regular, 10, 0)
        const photos = item.photos.filter((photo) => input.photos.has(photo.id))
        if (photos.length > 0) {
          ensure(THUMB + 8)
          let x = MARGIN
          for (const photo of photos) {
            if (x + THUMB > PAGE.width - MARGIN) {
              y -= THUMB + 6
              ensure(THUMB + 8)
              x = MARGIN
            }
            const bytes = input.photos.get(photo.id)
            if (!bytes) continue
            try {
              const jpeg = await sharp(bytes)
                .rotate()
                .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
                .jpeg({ quality: 70 })
                .toBuffer()
              const image = await pdf.embedJpg(jpeg)
              const scale = Math.min(THUMB / image.width, THUMB / image.height)
              page.drawImage(image, {
                x,
                y: y - image.height * scale,
                width: image.width * scale,
                height: image.height * scale,
              })
            } catch {
              page.drawText('(foto indisponível)', { x, y: y - 10, size: 8, font: regular })
            }
            x += THUMB + 8
          }
          y -= THUMB + 8
        }
        y -= 6
      }
      y -= 6
    }

    ensure(LEADING * 4)
    write('Ciência das partes', bold, 12, 4)
    write(
      'A ciência de cada parte é registrada na plataforma, com data e hora, após a conclusão do laudo.',
      regular,
      9,
      0,
    )
    return pdf.save()
  }
}
