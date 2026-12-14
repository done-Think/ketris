import type {
  ImportCommitResult,
  ImportDataByKind,
  ImportKind,
  ImportPreviewGridRow,
  ImportPreviewRow,
  ImportRowIssue,
} from '../types/data-import'

const recordSummary: { [Kind in ImportKind]: (data: ImportDataByKind[Kind]) => string } = {
  contacts: (contact) => `${contact.name} · ${contact.email}`,
  properties: (property) => `${property.code} · ${property.title}`,
  contracts: (contract) => `${contract.code} · ${contract.propertyCode} · ${contract.tenant.name}`,
}

export function describeImportIssue(
  issue: ImportRowIssue,
  columnLabels: Record<string, string>,
  messagesByCode: Record<string, string>,
  unknownCodeMessage: string,
) {
  const message = issue.code ? (messagesByCode[issue.code] ?? unknownCodeMessage) : issue.message
  const label = columnLabels[issue.path]
  return label ? `${label}: ${message}` : message
}

export function toPreviewGridRows<Kind extends ImportKind>(
  kind: Kind,
  rows: ImportPreviewRow<Kind>[],
  results: ImportCommitResult[],
  columnLabels: Record<string, string>,
  messagesByCode: Record<string, string>,
  unknownCodeMessage: string,
): ImportPreviewGridRow[] {
  const summarize = recordSummary[kind]
  const resultByRow = new Map(results.map((result) => [result.rowNumber, result]))
  return rows.map((row) => {
    const result = resultByRow.get(row.rowNumber)
    return {
      id: row.rowNumber,
      rowNumber: row.rowNumber,
      status: result?.outcome ?? (row.data ? 'ready' : 'invalid'),
      record: row.data ? summarize(row.data) : row.label,
      issues: (result?.issues ?? row.issues).map((issue) =>
        describeImportIssue(issue, columnLabels, messagesByCode, unknownCodeMessage),
      ),
    }
  })
}

export function toCommitRows<Kind extends ImportKind>(rows: ImportPreviewRow<Kind>[]) {
  return rows.flatMap((row) => (row.data ? [{ ...row.data, rowNumber: row.rowNumber }] : []))
}
