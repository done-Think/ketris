import { describe, expect, it } from 'vitest'

import { PreviewPropertyImportUseCase } from '@server/data-import/application/use-cases/preview-property-import.use-case'
import { SpreadsheetImportForbiddenError } from '@server/data-import/domain/errors'
import type { UserRole } from '@server/auth/domain/user.entity'

import { spreadsheetBody } from '../../fixtures/spreadsheet-body'

const actor = { actorTenantId: 'tenant-1', actorId: 'owner-1', actorRole: 'OWNER' as UserRole }
const header =
  'Código;Título;Finalidade;Tipo;Valor;Aluguel (venda e aluguel);Condomínio;IPTU;Quartos;' +
  'Banheiros;Vagas;Área (m²);Rua;Número;Complemento;Bairro;Cidade;UF;CEP;' +
  'E-mail do proprietário;Descrição'

describe('PreviewPropertyImportUseCase', () => {
  const useCase = new PreviewPropertyImportUseCase()

  it('reads Brazilian numbers and labels and reports the invalid rows', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'pt-BR',
      body: spreadsheetBody([
        header,
        'IMV-1;Apto centro;Aluguel;Apartamento;2.500,00;;650,5;120;2;1;1;68,5;Rua A;10;Ap 12;Centro;Pouso Alegre;MG;37550-000;Dono@Example.test;',
        'IMV-2;Casa;venda e aluguel;Casa;800000;3.200;;;;;;;Rua B;20;;Centro;Pouso Alegre;MG;37550000;;Com quintal',
        'IMV-3;Sala;Aluguel;Comercial;1.000;1.500;;;;;;;Rua C;30;;Centro;Pouso Alegre;MG;37550000;;',
        'IMV-4;Loja;Aluguel;Comercial;abc;;;;;;;;Rua D;40;;Centro;Pouso Alegre;MG;00000000;;',
        'IMV-1;Apto repetido;Aluguel;Apartamento;1000;;;;;;;;Rua E;50;;Centro;Pouso Alegre;MG;37550000;;',
      ]),
    })

    expect(rows[0]).toEqual({
      rowNumber: 2,
      label: 'IMV-1 · Apto centro',
      data: {
        code: 'IMV-1',
        title: 'Apto centro',
        purpose: 'RENT',
        type: 'APARTMENT',
        price: 2500,
        rentalPrice: null,
        condoFee: 650.5,
        propertyTax: 120,
        bedrooms: 2,
        bathrooms: 1,
        parkingSpots: 1,
        areaSqm: 68.5,
        street: 'Rua A',
        number: '10',
        complement: 'Ap 12',
        neighborhood: 'Centro',
        city: 'Pouso Alegre',
        state: 'MG',
        zipCode: '37550000',
        ownerEmail: 'dono@example.test',
        description: null,
      },
      issues: [],
    })
    expect(rows[1].data).toMatchObject({ purpose: 'BOTH', type: 'HOUSE', rentalPrice: 3200 })
    expect(rows[2]).toMatchObject({
      data: null,
      issues: [{ path: 'rentalPrice', message: expect.stringContaining('venda e aluguel') }],
    })
    expect(rows[3].issues.map((issue) => issue.path).sort()).toEqual(['price', 'zipCode'])
    expect(rows[4]).toMatchObject({
      label: 'IMV-1 · Apto repetido',
      data: null,
      issues: [{ path: 'code' }],
    })
  })

  it('refuses an owner email longer than the CRM accepts', async () => {
    const longEmail = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.test`
    const rows = await useCase.execute({
      ...actor,
      locale: 'pt-BR',
      body: spreadsheetBody([
        header,
        `IMV-1;Apto;Aluguel;Apartamento;1000;;;;;;;;Rua A;10;;Centro;Pouso Alegre;MG;37550000;${longEmail};`,
      ]),
    })

    expect(longEmail.length).toBeGreaterThan(254)
    expect(rows[0]).toMatchObject({ data: null, issues: [{ path: 'ownerEmail' }] })
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)('refuses %s', async (actorRole) => {
    await expect(
      useCase.execute({ ...actor, actorRole, locale: 'pt-BR', body: new Uint8Array() }),
    ).rejects.toThrow(SpreadsheetImportForbiddenError)
  })
})
