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
  it('mostra só os 2 últimos dígitos', () => {
    expect(maskCpf('52998224725')).toBe('***.***.***-25')
  })

  it('ignora a formatação ao mascarar', () => {
    expect(maskCpf('529.982.247-25')).toBe('***.***.***-25')
  })
})

describe('redactPartyCpfsForReader', () => {
  it('mantém todos os CPFs para a gestão da imobiliária do contrato', () => {
    expect(
      cpfs(redactPartyCpfsForReader(contract, { kind: 'tenant', tenantId: 'agency-1' })),
    ).toEqual(['52998224725', '98765432100', '11144477735'])
  })

  it('mostra ao locatário só o próprio CPF completo', () => {
    expect(
      cpfs(redactPartyCpfsForReader(contract, { kind: 'party', userId: 'renter-user' })),
    ).toEqual(['***.***.***-25', '98765432100', '***.***.***-35'])
  })

  it('mostra ao proprietário vinculado ao imóvel só o próprio CPF completo', () => {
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

  it('trata como parte o locador de outra conta que lê o contrato da imobiliária', () => {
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

  it('não altera o contrato recebido', () => {
    redactPartyCpfsForReader(contract, { kind: 'party', userId: 'renter-user' })
    expect(cpfs(contract)).toEqual(['52998224725', '98765432100', '11144477735'])
  })
})
