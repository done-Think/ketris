import { spreadsheetMaxBytes } from '@shared/contracts/imports/spreadsheet-limits'

export const spreadsheetTooLargeMessage = `Planilha muito grande. O limite é ${spreadsheetMaxBytes / (1024 * 1024)}MB.`
