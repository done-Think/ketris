export function spreadsheetBody(lines: string[]): Uint8Array {
  return new TextEncoder().encode(lines.join('\r\n'))
}
