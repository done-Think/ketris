import { describe, expect, it } from 'vitest'
import type { UserRole } from '@server/auth/domain/user.entity'
import {
  resolveContractManageScope,
  resolveContractReadScope,
} from '../../domain/contract-access-rules'
import { ContractRenterForbiddenError } from '../../domain/errors'

describe('resolveContractManageScope', () => {
  it.each(['OWNER'] as const)('allows every contract of the tenant for %s', (role) => {
    expect(resolveContractManageScope('user-1', role)).toEqual({})
  })

  it('limits the AGENT to the contracts of the properties they are responsible for', () => {
    expect(resolveContractManageScope('agent-1', 'AGENT')).toEqual({ responsibleId: 'agent-1' })
  })

  it('blocks an unknown role with 403 instead of allowing the whole tenant', () => {
    const unknownRole = 'MANAGER' as unknown as UserRole

    expect(() => resolveContractManageScope('user-1', unknownRole)).toThrow(
      expect.objectContaining({ status: 403, code: 'FORBIDDEN' }),
    )
    expect(() => resolveContractManageScope('user-1', unknownRole)).not.toThrow(
      ContractRenterForbiddenError,
    )
  })

  it('blocks RENTER with 403', () => {
    expect(() => resolveContractManageScope('renter-1', 'RENTER')).toThrow(
      ContractRenterForbiddenError,
    )
    expect(() => resolveContractManageScope('renter-1', 'RENTER')).toThrow(
      expect.objectContaining({ status: 403, code: 'FORBIDDEN' }),
    )
  })
})

describe('resolveContractReadScope', () => {
  it.each(['OWNER'] as const)(
    'allows %s to read the whole tenant and the contracts where they are the linked landlord',
    (role) => {
      expect(resolveContractReadScope('tenant-1', 'user-1', role)).toEqual({
        kind: 'tenant',
        tenantId: 'tenant-1',
        landlordUserId: 'user-1',
      })
    },
  )

  it('limits AGENT reads to the properties they are responsible for', () => {
    expect(resolveContractReadScope('tenant-1', 'agent-1', 'AGENT')).toEqual({
      kind: 'tenant',
      tenantId: 'tenant-1',
      responsibleId: 'agent-1',
    })
  })

  it('limits the RENTER to the contracts where they are the linked party, without filtering by their tenant', () => {
    expect(resolveContractReadScope('locatarios', 'renter-1', 'RENTER')).toEqual({
      kind: 'party',
      userId: 'renter-1',
    })
  })

  it('limits the PROPERTY_OWNER to the contracts of their properties, read-only', () => {
    expect(resolveContractReadScope('tenant-1', 'owner-1', 'PROPERTY_OWNER')).toEqual({
      kind: 'propertyOwner',
      tenantId: 'tenant-1',
      ownerId: 'owner-1',
    })
    expect(() => resolveContractManageScope('owner-1', 'PROPERTY_OWNER')).toThrow(
      expect.objectContaining({ status: 403 }),
    )
  })

  it('blocks an unknown role with 403', () => {
    const unknownRole = 'MANAGER' as unknown as UserRole

    expect(() => resolveContractReadScope('tenant-1', 'user-1', unknownRole)).toThrow(
      expect.objectContaining({ status: 403, code: 'FORBIDDEN' }),
    )
  })
})
