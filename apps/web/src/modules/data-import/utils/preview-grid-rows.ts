import type {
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

export function describeImportIssue(issue: ImportRowIssue, columnLabels: Record<string, string>) {
  const label = columnLabels[issue.path]
  return label ? `${label}: ${issue.message}` : issue.message
}

export function toPreviewGridRows<Kind extends ImportKind>(
  kind: Kind,
  rows: ImportPreviewRow<Kind>[],
  columnLabels: Record<string, string>,
): ImportPreviewGridRow[] {
  const summarize = recordSummary[kind]
  return rows.map((row) => ({
    id: row.rowNumber,
    rowNumber: row.rowNumber,
    ready: row.data !== null,
    record: row.data ? summarize(row.data) : row.label,
    issues: row.issues.map((issue) => describeImportIssue(issue, columnLabels)),
  }))
}
