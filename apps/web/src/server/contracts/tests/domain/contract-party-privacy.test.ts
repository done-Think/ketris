import { describe, expect, it } from 'vitest'
import { maskCpf, redactPartyCpfsForReader } from '../../domain/contract-party-privacy'

const contract = {
  tenantId: 'agency-1',
  parties: [
    { userId: 'landlord-user', role: 'LANDLORD' as const, cpf: '52998224725' },
    { userId: 'renter-user', role: 'RENTER' as const, cpf: '98765432100' },
    { userId: null, role: 'GUARANTOR' as const, cpf: '11144477735' },
  ],
}
const cpfs = (value: typeof contract) => value.parties.map((party) => party.cpf)

describe('maskCpf', () => {
  it('shows only the last 2 digits', () => {
    expect(maskCpf('52998224725')).toBe('***.***.***-25')
  })

  it('ignores the formatting when masking', () => {
    expect(maskCpf('529.982.247-25')).toBe('***.***.***-25')
  })
})

describe('redactPartyCpfsForReader', () => {
  it('keeps every CPF for the management of the contract agency', () => {
    expect(
      cpfs(redactPartyCpfsForReader(contract, { kind: 'tenant', tenantId: 'agency-1' })),
    ).toEqual(['52998224725', '98765432100', '11144477735'])
  })

  it('shows the renter only their own full CPF', () => {
    expect(
      cpfs(redactPartyCpfsForReader(contract, { kind: 'party', userId: 'renter-user' })),
    ).toEqual(['***.***.***-25', '98765432100', '***.***.***-35'])
  })

  it('shows the owner linked to the property only their own full CPF', () => {
    expect(
      cpfs(
        redactPartyCpfsForReader(contract, {
          kind: 'propertyOwner',
          tenantId: 'agency-1',
          ownerId: 'landlord-user',
        }),
      ),
    ).toEqual(['52998224725', '***.***.***-00', '***.***.***-35'])
  })

  it('treats a landlord from another account who reads the agency contract as a party', () => {
    expect(
      cpfs(
        redactPartyCpfsForReader(contract, {
          kind: 'tenant',
          tenantId: 'individual-owner-account',
          landlordUserId: 'landlord-user',
        }),
      ),
    ).toEqual(['52998224725', '***.***.***-00', '***.***.***-35'])
  })

  it('does not change the received contract', () => {
    redactPartyCpfsForReader(contract, { kind: 'party', userId: 'renter-user' })
    expect(cpfs(contract)).toEqual(['52998224725', '98765432100', '11144477735'])
  })
})
