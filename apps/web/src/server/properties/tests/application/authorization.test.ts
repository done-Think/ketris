import { describe, expect, it } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import { assertCanEditProperties, assertPropertyAccess } from '../../application/authorization'
import { PropertyNotFoundError } from '../../domain/errors'

const property = (responsibleId: string, ownerId: string | null = null) => ({
  responsibleId,
  ownerId,
})

describe('assertPropertyAccess', () => {
  it('does not restrict the OWNER, even when not responsible', () => {
    expect(() => assertPropertyAccess(property('outro-usuario'), 'actor-1', 'OWNER')).not.toThrow()
  })

  it('allows the AGENT responsible for the property', () => {
    expect(() => assertPropertyAccess(property('actor-1'), 'actor-1', 'AGENT')).not.toThrow()
  })

  it('blocks an AGENT who is not responsible for the property', () => {
    expect(() => assertPropertyAccess(property('outro-agente'), 'actor-1', 'AGENT')).toThrow(
      PropertyNotFoundError,
    )
  })

  it('allows the PROPERTY_OWNER only on the property they own', () => {
    expect(() =>
      assertPropertyAccess(property('agente', 'actor-1'), 'actor-1', 'PROPERTY_OWNER'),
    ).not.toThrow()
    expect(() =>
      assertPropertyAccess(property('actor-1', 'outro-dono'), 'actor-1', 'PROPERTY_OWNER'),
    ).toThrow(PropertyNotFoundError)
  })

  it('always blocks a RENTER, even if they were somehow responsible', () => {
    expect(() => assertPropertyAccess(property('actor-1', 'actor-1'), 'actor-1', 'RENTER')).toThrow(
      PropertyNotFoundError,
    )
  })
})

describe('property write permissions', () => {
  it.each(['OWNER', 'AGENT', 'PROPERTY_OWNER'] as const)(
    '%s creates, edits, publishes and deletes',
    (role) => {
      expect(() => assertCanEditProperties(role)).not.toThrow()
    },
  )

  it('denies property writes to a RENTER', () => {
    expect(() => assertCanEditProperties('RENTER')).toThrow(ForbiddenError)
  })
})
