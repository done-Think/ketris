const byteOrderMark = '\uFEFF'

function csvCell(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

export function csvText(lines: string[][]): string {
  return byteOrderMark + lines.map((line) => line.map(csvCell).join(';')).join('\r\n') + '\r\n'
}

export function downloadCsv(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
