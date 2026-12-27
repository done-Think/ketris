import type { AgendaEvent } from './agenda-event.entity'
import type { AgendaEventOutcome } from '../types/agenda-event'

export function isReviewableVisit(event: Pick<AgendaEvent, 'type' | 'internal'>): boolean {
  return event.type === 'VISIT' && !event.internal
}

export function visitReviewInvitationAction(
  event: Pick<AgendaEvent, 'type' | 'internal'>,
  outcome: AgendaEventOutcome,
): 'issue' | 'cancel' | null {
  if (!isReviewableVisit(event)) return null
  return outcome === 'COMPLETED' ? 'issue' : 'cancel'
}
