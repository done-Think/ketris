import type { Inspection, InspectionDifference } from '../../types/inspection'

export interface InspectionReportInput {
  contractCode: string
  propertyTitle: string
  inspection: Inspection
  /** Only for the exit inspection: what changed compared with the entry one. */
  differences: InspectionDifference[] | null
  photos: Map<string, Uint8Array>
  generatedAt: Date
}

export interface InspectionReportRenderer {
  render(input: InspectionReportInput): Promise<Uint8Array>
}
