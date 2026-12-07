import type { opportunityResponseActions } from '@shared/config/opportunity-response-actions'

export type OpportunityResponseAction = (typeof opportunityResponseActions)[number]
type OpportunityStatus = 'DRAFT' | 'SENT' | 'IN_NEGOTIATION' | 'ACCEPTED' | 'REJECTED'

const allowedTransitions: Record<OpportunityStatus, readonly OpportunityStatus[]> = {
  DRAFT: ['SENT', 'REJECTED'],
  SENT: ['IN_NEGOTIATION', 'ACCEPTED', 'REJECTED'],
  IN_NEGOTIATION: ['SENT', 'ACCEPTED', 'REJECTED'],
  ACCEPTED: [],
  REJECTED: ['IN_NEGOTIATION'],
}

export function canTransition(from: OpportunityStatus, to: OpportunityStatus): boolean {
  if (from === to) return true

  return allowedTransitions[from].includes(to)
}

export function allowedNextStatuses(from: OpportunityStatus): readonly OpportunityStatus[] {
  return allowedTransitions[from]
}

const responseTargetStatus: Record<OpportunityResponseAction, OpportunityStatus> = {
  ACCEPT: 'ACCEPTED',
  REJECT: 'REJECTED',
  REQUEST_INFORMATION: 'IN_NEGOTIATION',
}

export function statusForResponse(action: OpportunityResponseAction): OpportunityStatus {
  return responseTargetStatus[action]
}

export function canRespond(status: OpportunityStatus): boolean {
  return status === 'SENT' || status === 'IN_NEGOTIATION' || status === 'REJECTED'
}

export function canRespondWith(
  status: OpportunityStatus,
  action: OpportunityResponseAction,
): boolean {
  if (!canRespond(status)) return false
  const nextStatus = statusForResponse(action)
  if (status === nextStatus) return action === 'REQUEST_INFORMATION'

  return canTransition(status, nextStatus)
}
