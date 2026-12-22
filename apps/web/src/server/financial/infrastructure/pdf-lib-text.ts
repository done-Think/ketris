import type { PDFFont } from 'pdf-lib'

export function encodable(text: string, font: PDFFont): string {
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

export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of encodable(text, font).split(' ').filter(Boolean)) {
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

export function fit(text: string, font: PDFFont, size: number, width: number): string {
  let value = encodable(text, font)
  if (font.widthOfTextAtSize(value, size) <= width) return value
  while (value.length > 1 && font.widthOfTextAtSize(`${value}...`, size) > width)
    value = value.slice(0, -1)
  return `${value}...`
}
