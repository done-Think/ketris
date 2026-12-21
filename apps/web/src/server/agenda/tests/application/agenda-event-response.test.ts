import { expect, it } from 'vitest'
import type { AgendaEvent } from '../../domain/agenda-event.entity'
import {
  toAgendaEventReadResponse,
  toAgendaEventResponse,
} from '../../application/agenda-event-response'

const event: AgendaEvent = {
  id: 'event',
  tenantId: 'agency',
  responsibleId: 'agent',
  responsibleName: 'Corretora',
  createdById: 'manager',
  createdBy: { name: 'Marina', role: 'OWNER' },
  ownerUserId: 'renter',
  dono: { id: 'renter', name: 'Locatário', email: 'renter@example.test' },
  participants: [],
  propertyId: 'property',
  freeFormPropertyReference: null,
  propertyLabel: null,
  title: 'Vistoria',
  type: 'INSPECTION',
  audience: 'SHARED_TEAM',
  internal: false,
  status: 'CANCELLED',
  start: new Date('2031-03-01T15:00:00Z'),
  end: new Date('2031-03-01T16:00:00Z'),
  participantName: 'Contato privado',
  participantPhone: '11999999999',
  notes: 'Nota privada',
  canceledById: 'manager',
  canceledAt: new Date(),
  cancellationReason: 'Motivo privado',
  createdAt: new Date(),
  updatedAt: new Date(),
}
it('marks a linked broker as read-only in actor-specific responses', () => {
  const shared = {
    ...event,
    participants: [{ id: 'guest', name: 'Guest', email: 'guest@example.test' }],
  }
  expect(toAgendaEventReadResponse(shared, 'AGENT', 'guest')).toMatchObject({ readOnly: true })
  expect(toAgendaEventReadResponse(shared, 'AGENT', 'agent')).toMatchObject({ readOnly: false })
})
it('includes the real name and role of the creator in the full view', () => {
  expect(toAgendaEventResponse(event)).toMatchObject({
    createdById: 'manager',
    createdBy: { name: 'Marina', role: 'OWNER' },
    cancellationReason: 'Motivo privado',
  })
})
it('keeps the reduced view without the creator, contact, notes or third-party reason', () => {
  const response = toAgendaEventReadResponse(event, 'RENTER', 'renter')
  expect(response).not.toHaveProperty('createdBy')
  expect(response).not.toHaveProperty('createdById')
  expect(response).not.toHaveProperty('participantPhone')
  expect(response).not.toHaveProperty('notes')
  expect(response).not.toHaveProperty('cancellationReason')
  expect(response).not.toHaveProperty('tenantId')
})
