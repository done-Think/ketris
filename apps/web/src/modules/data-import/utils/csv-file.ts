const byteOrderMark = '\uFEFF'

function csvCell(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

export function csvText(lines: string[][]): string {
  return byteOrderMark + lines.map((line) => line.map(csvCell).join(';')).join('\r\n') + '\r\n'
}
