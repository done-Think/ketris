import type { PropertyStatus } from '../types/property'

const publishableStatuses: readonly PropertyStatus[] = ['DRAFT', 'INACTIVE']

export function canPublishStatus(status: PropertyStatus): boolean {
  return publishableStatuses.includes(status)
}
