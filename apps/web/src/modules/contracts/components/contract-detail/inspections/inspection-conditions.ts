import type { InspectionItemCondition } from '../../../types/inspection'

export const inspectionConditions: InspectionItemCondition[] = [
  'EXCELLENT',
  'GOOD',
  'FAIR',
  'POOR',
  'DAMAGED',
]

export function conditionColor(
  condition: InspectionItemCondition,
): 'success' | 'info' | 'warning' | 'error' {
  if (condition === 'EXCELLENT') return 'success'
  if (condition === 'GOOD') return 'info'
  if (condition === 'FAIR') return 'warning'
  return 'error'
}
