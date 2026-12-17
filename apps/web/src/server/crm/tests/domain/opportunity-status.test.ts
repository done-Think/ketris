import { describe, expect, it } from 'vitest'

import {
  allowedNextStatuses,
  canRespond,
  canRespondWith,
  canTransition,
  statusForResponse,
} from '@shared/contracts/crm/opportunity-status'
import type { OpportunityResponseAction } from '@shared/contracts/crm/opportunity-status'
import type { OpportunityStatus } from '../../domain/opportunity.entity'

const statuses: OpportunityStatus[] = ['DRAFT', 'SENT', 'IN_NEGOTIATION', 'ACCEPTED', 'REJECTED']
const actions: OpportunityResponseAction[] = ['ACCEPT', 'REJECT', 'REQUEST_INFORMATION']

const transitionTable: Record<OpportunityStatus, OpportunityStatus[]> = {
  DRAFT: ['DRAFT', 'SENT', 'REJECTED'],
  SENT: ['SENT', 'IN_NEGOTIATION', 'ACCEPTED', 'REJECTED'],
  IN_NEGOTIATION: ['SENT', 'IN_NEGOTIATION', 'ACCEPTED', 'REJECTED'],
  ACCEPTED: ['ACCEPTED'],
  REJECTED: ['IN_NEGOTIATION', 'REJECTED'],
}

const responseTable: Record<OpportunityStatus, OpportunityResponseAction[]> = {
  DRAFT: [],
  SENT: ['ACCEPT', 'REJECT', 'REQUEST_INFORMATION'],
  IN_NEGOTIATION: ['ACCEPT', 'REJECT', 'REQUEST_INFORMATION'],
  ACCEPTED: [],
  REJECTED: ['REQUEST_INFORMATION'],
}

describe('canTransition', () => {
  it('allows the normal pipeline transitions', () => {
    expect(canTransition('DRAFT', 'SENT')).toBe(true)
    expect(canTransition('SENT', 'IN_NEGOTIATION')).toBe(true)
    expect(canTransition('IN_NEGOTIATION', 'ACCEPTED')).toBe(true)
    expect(canTransition('SENT', 'REJECTED')).toBe(true)
  })

  it('allows reopening a rejected opportunity for negotiation', () => {
    expect(canTransition('REJECTED', 'IN_NEGOTIATION')).toBe(true)
  })

  it('allows keeping the same status (no-op)', () => {
    expect(canTransition('SENT', 'SENT')).toBe(true)
    expect(canTransition('ACCEPTED', 'ACCEPTED')).toBe(true)
  })

  it('never allows leaving ACCEPTED — it is terminal, a prerequisite of the contract (FR-014)', () => {
    expect(canTransition('ACCEPTED', 'SENT')).toBe(false)
    expect(canTransition('ACCEPTED', 'IN_NEGOTIATION')).toBe(false)
    expect(canTransition('ACCEPTED', 'REJECTED')).toBe(false)
    expect(canTransition('ACCEPTED', 'DRAFT')).toBe(false)
  })

  it('does not allow jumping straight from DRAFT to ACCEPTED', () => {
    expect(canTransition('DRAFT', 'ACCEPTED')).toBe(false)
  })

  it('does not allow going back from an advanced status to DRAFT', () => {
    expect(canTransition('SENT', 'DRAFT')).toBe(false)
    expect(canTransition('IN_NEGOTIATION', 'DRAFT')).toBe(false)
    expect(canTransition('REJECTED', 'DRAFT')).toBe(false)
  })
})

describe('allowedNextStatuses', () => {
  it('matches the canTransition rules exactly', () => {
    expect(allowedNextStatuses('ACCEPTED')).toEqual([])
    expect(allowedNextStatuses('DRAFT')).toEqual(['SENT', 'REJECTED'])
  })
})

describe('statusForResponse', () => {
  it('maps each answer action to its status', () => {
    expect(statusForResponse('ACCEPT')).toBe('ACCEPTED')
    expect(statusForResponse('REJECT')).toBe('REJECTED')
    expect(statusForResponse('REQUEST_INFORMATION')).toBe('IN_NEGOTIATION')
  })
})

describe('canRespond', () => {
  it('allows answering sent, in-negotiation or rejected proposals', () => {
    expect(canRespond('SENT')).toBe(true)
    expect(canRespond('IN_NEGOTIATION')).toBe(true)
    expect(canRespond('REJECTED')).toBe(true)
  })

  it('does not allow answering a draft — it was not sent to the broker yet', () => {
    expect(canRespond('DRAFT')).toBe(false)
  })

  it('does not allow answering an opportunity that was already accepted', () => {
    expect(canRespond('ACCEPTED')).toBe(false)
  })
})

describe('exhaustive transition table', () => {
  it.each(statuses.flatMap((from) => statuses.map((to) => [from, to] as const)))(
    'canTransition(%s, %s) segue a tabela',
    (from, to) => {
      expect(canTransition(from, to)).toBe(transitionTable[from].includes(to))
    },
  )
})

describe('canRespondWith', () => {
  it.each(statuses.flatMap((status) => actions.map((action) => [status, action] as const)))(
    'answering %s with %s follows the answer table',
    (status, action) => {
      expect(canRespondWith(status, action)).toBe(responseTable[status].includes(action))
    },
  )

  it.each(statuses.flatMap((status) => actions.map((action) => [status, action] as const)))(
    'answering %s with %s never allows a transition that the PATCH would reject',
    (status, action) => {
      if (canRespondWith(status, action)) {
        expect(canRespond(status)).toBe(true)
        expect(canTransition(status, statusForResponse(action))).toBe(true)
      }
    },
  )

  it('does not allow accepting a rejected proposal', () => {
    expect(canRespondWith('REJECTED', 'ACCEPT')).toBe(false)
  })
})
