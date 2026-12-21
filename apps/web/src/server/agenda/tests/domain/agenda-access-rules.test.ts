import { describe, expect, it } from 'vitest'

import type { AgendaEvent } from '../../domain/agenda-event.entity'
import {
  assertCanManageAgendaEvent,
  canLinkUserToAgendaEvent,
  resolveAgendaReadScope,
} from '../../domain/agenda-access-rules'

const event = (overrides: Partial<AgendaEvent> = {}) =>
  ({
    responsibleId: 'agent-1',
    createdById: 'agent-1',
    audience: 'SHARED_TEAM',
    internal: false,
    ...overrides,
  }) as AgendaEvent

describe('assertCanManageAgendaEvent', () => {
  it('keeps explicitly linked brokers read-only without restricting the responsible broker', () => {
    const shared = event({
      participants: [{ id: 'guest', name: 'Guest', email: 'guest@example.test' }],
    })
    expect(() => assertCanManageAgendaEvent('AGENT', 'guest', shared)).toThrow()
    expect(() => assertCanManageAgendaEvent('AGENT', 'agent-1', shared)).not.toThrow()
    expect(() => assertCanManageAgendaEvent('OWNER', 'owner-1', shared)).not.toThrow()
  })
  it('the OWNER manages any event of the agency', () => {
    expect(() =>
      assertCanManageAgendaEvent('OWNER', 'owner-1', event({ internal: true })),
    ).not.toThrow()
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)(
    '%s manages only the events they created or are responsible for',
    (role) => {
      expect(() =>
        assertCanManageAgendaEvent(role, 'user-1', event({ createdById: 'user-1' })),
      ).not.toThrow()
      expect(() =>
        assertCanManageAgendaEvent(role, 'user-1', event({ responsibleId: 'user-1' })),
      ).not.toThrow()
      expect(() => assertCanManageAgendaEvent(role, 'user-1', event())).toThrow(
        expect.objectContaining({ status: 403, code: 'FORBIDDEN' }),
      )
    },
  )
})

describe('resolveAgendaReadScope', () => {
  it('uses the whole tenant for the agency owner (OWNER)', () => {
    expect(
      resolveAgendaReadScope({
        actorTenantId: 'tenant-1',
        actorUserId: 'user-1',
        actorRole: 'OWNER',
      }),
    ).toEqual({ kind: 'tenant', tenantId: 'tenant-1' })
  })

  it.each(['AGENT', 'PROPERTY_OWNER'] as const)(
    'uses the tenant and the user for %s',
    (actorRole) => {
      expect(
        resolveAgendaReadScope({ actorTenantId: 'tenant-1', actorUserId: 'user-1', actorRole }),
      ).toEqual({
        kind: actorRole === 'AGENT' ? 'agent' : 'owner',
        tenantId: 'tenant-1',
        userId: 'user-1',
      })
    },
  )

  it('uses the link to their own user (and not the tenant) for a RENTER', () => {
    expect(
      resolveAgendaReadScope({
        actorTenantId: 'renters-tenant',
        actorUserId: 'renter-1',
        actorRole: 'RENTER',
      }),
    ).toEqual({ kind: 'linkedUser', userId: 'renter-1' })
  })
})

describe('canLinkUserToAgendaEvent', () => {
  const approvedAt = new Date('2026-01-01T00:00:00.000Z')

  it('accepts an active RENTER of the shared renters tenant', () => {
    expect(
      canLinkUserToAgendaEvent(
        {
          tenantId: 'renters-tenant',
          role: 'RENTER',
          active: true,
          membershipApprovedAt: approvedAt,
        },
        'tenant-1',
      ),
    ).toBe(true)
  })

  it('rejects an inactive RENTER', () => {
    expect(
      canLinkUserToAgendaEvent(
        {
          tenantId: 'renters-tenant',
          role: 'RENTER',
          active: false,
          membershipApprovedAt: approvedAt,
        },
        'tenant-1',
      ),
    ).toBe(false)
  })

  it.each(['OWNER', 'AGENT'] as const)(
    'accepts an active and approved %s of the event tenant',
    (role) => {
      expect(
        canLinkUserToAgendaEvent(
          { tenantId: 'tenant-1', role, active: true, membershipApprovedAt: approvedAt },
          'tenant-1',
        ),
      ).toBe(true)
    },
  )

  it('rejects a team member of another tenant', () => {
    expect(
      canLinkUserToAgendaEvent(
        { tenantId: 'tenant-2', role: 'AGENT', active: true, membershipApprovedAt: approvedAt },
        'tenant-1',
      ),
    ).toBe(false)
  })

  it('rejects a team member who is inactive or has a membership waiting for approval', () => {
    expect(
      canLinkUserToAgendaEvent(
        { tenantId: 'tenant-1', role: 'AGENT', active: false, membershipApprovedAt: approvedAt },
        'tenant-1',
      ),
    ).toBe(false)
    expect(
      canLinkUserToAgendaEvent(
        { tenantId: 'tenant-1', role: 'AGENT', active: true, membershipApprovedAt: null },
        'tenant-1',
      ),
    ).toBe(false)
  })
})
