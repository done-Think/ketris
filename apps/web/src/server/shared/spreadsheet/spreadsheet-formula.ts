export function startsLikeSpreadsheetFormula(text: string): boolean {
  return /^[=+\-@\t\r]/.test(text)
}
