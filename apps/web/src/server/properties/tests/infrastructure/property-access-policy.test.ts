import { describe, expect, it } from 'vitest'

import {
  canAccessProperty,
  propertyBrokerAccessWhere,
} from '../../infrastructure/property-access-policy'

const property = { responsibleId: 'agent-1', ownerId: 'owner-1', brokerIds: ['agent-2'] }

describe('property access policy', () => {
  it('always lets the responsible broker in and the shared broker only when asked', () => {
    expect(
      canAccessProperty({ id: 'agent-1', role: 'AGENT' }, property, {
        includeSharedBrokers: false,
      }),
    ).toBe(true)
    expect(
      canAccessProperty({ id: 'agent-2', role: 'AGENT' }, property, { includeSharedBrokers: true }),
    ).toBe(true)
    expect(
      canAccessProperty({ id: 'agent-2', role: 'AGENT' }, property, {
        includeSharedBrokers: false,
      }),
    ).toBe(false)
    expect(
      canAccessProperty({ id: 'agent-3', role: 'AGENT' }, property, { includeSharedBrokers: true }),
    ).toBe(false)
  })

  it('lets only the property owner in for owner accounts and nobody else', () => {
    const options = { includeSharedBrokers: true }
    expect(canAccessProperty({ id: 'owner-1', role: 'PROPERTY_OWNER' }, property, options)).toBe(
      true,
    )
    expect(canAccessProperty({ id: 'owner-2', role: 'PROPERTY_OWNER' }, property, options)).toBe(
      false,
    )
    expect(canAccessProperty({ id: 'renter-1', role: 'RENTER' }, property, options)).toBe(false)
  })

  it('builds a responsible-only filter, or one that also covers active shared brokers', () => {
    expect(
      propertyBrokerAccessWhere('tenant-1', 'agent-1', { includeSharedBrokers: false }),
    ).toEqual({ tenantId: 'tenant-1', responsibleId: 'agent-1' })
    expect(
      propertyBrokerAccessWhere('tenant-1', 'agent-1', { includeSharedBrokers: true }),
    ).toMatchObject({
      tenantId: 'tenant-1',
      OR: [
        { responsibleId: 'agent-1' },
        { brokerAccess: { some: { tenantId: 'tenant-1', userId: 'agent-1' } } },
      ],
    })
  })
})
