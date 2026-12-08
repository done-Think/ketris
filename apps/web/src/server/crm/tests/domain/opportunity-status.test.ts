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
  it('permite transições do funil normal', () => {
    expect(canTransition('DRAFT', 'SENT')).toBe(true)
    expect(canTransition('SENT', 'IN_NEGOTIATION')).toBe(true)
    expect(canTransition('IN_NEGOTIATION', 'ACCEPTED')).toBe(true)
    expect(canTransition('SENT', 'REJECTED')).toBe(true)
  })

  it('permite reabrir uma oportunidade recusada para negociação', () => {
    expect(canTransition('REJECTED', 'IN_NEGOTIATION')).toBe(true)
  })

  it('permite manter o mesmo status (no-op)', () => {
    expect(canTransition('SENT', 'SENT')).toBe(true)
    expect(canTransition('ACCEPTED', 'ACCEPTED')).toBe(true)
  })

  it('nunca permite sair de ACEITA — é terminal, pré-requisito do Contrato (FR-014)', () => {
    expect(canTransition('ACCEPTED', 'SENT')).toBe(false)
    expect(canTransition('ACCEPTED', 'IN_NEGOTIATION')).toBe(false)
    expect(canTransition('ACCEPTED', 'REJECTED')).toBe(false)
    expect(canTransition('ACCEPTED', 'DRAFT')).toBe(false)
  })

  it('não permite pular direto de RASCUNHO para ACEITA', () => {
    expect(canTransition('DRAFT', 'ACCEPTED')).toBe(false)
  })

  it('não permite voltar de um status avançado para RASCUNHO', () => {
    expect(canTransition('SENT', 'DRAFT')).toBe(false)
    expect(canTransition('IN_NEGOTIATION', 'DRAFT')).toBe(false)
    expect(canTransition('REJECTED', 'DRAFT')).toBe(false)
  })
})

describe('allowedNextStatuses', () => {
  it('reflete exatamente as regras de canTransition', () => {
    expect(allowedNextStatuses('ACCEPTED')).toEqual([])
    expect(allowedNextStatuses('DRAFT')).toEqual(['SENT', 'REJECTED'])
  })
})

describe('statusForResponse', () => {
  it('mapeia cada ação de resposta para o status correspondente', () => {
    expect(statusForResponse('ACCEPT')).toBe('ACCEPTED')
    expect(statusForResponse('REJECT')).toBe('REJECTED')
    expect(statusForResponse('REQUEST_INFORMATION')).toBe('IN_NEGOTIATION')
  })
})

describe('canRespond', () => {
  it('permite responder propostas enviadas, em negociação ou recusadas', () => {
    expect(canRespond('SENT')).toBe(true)
    expect(canRespond('IN_NEGOTIATION')).toBe(true)
    expect(canRespond('REJECTED')).toBe(true)
  })

  it('não permite responder um rascunho — ainda não foi enviado ao corretor', () => {
    expect(canRespond('DRAFT')).toBe(false)
  })

  it('não permite responder de novo uma oportunidade já aceita', () => {
    expect(canRespond('ACCEPTED')).toBe(false)
  })
})

describe('tabela exaustiva de transições', () => {
  it.each(statuses.flatMap((from) => statuses.map((to) => [from, to] as const)))(
    'canTransition(%s, %s) segue a tabela',
    (from, to) => {
      expect(canTransition(from, to)).toBe(transitionTable[from].includes(to))
    },
  )
})

describe('canRespondWith', () => {
  it.each(statuses.flatMap((status) => actions.map((action) => [status, action] as const)))(
    'responder %s com %s segue a tabela de respostas',
    (status, action) => {
      expect(canRespondWith(status, action)).toBe(responseTable[status].includes(action))
    },
  )

  it.each(statuses.flatMap((status) => actions.map((action) => [status, action] as const)))(
    'responder %s com %s nunca permite uma transição que o PATCH recusaria',
    (status, action) => {
      if (canRespondWith(status, action)) {
        expect(canRespond(status)).toBe(true)
        expect(canTransition(status, statusForResponse(action))).toBe(true)
      }
    },
  )

  it('não deixa aceitar uma proposta recusada', () => {
    expect(canRespondWith('REJECTED', 'ACCEPT')).toBe(false)
  })
})
