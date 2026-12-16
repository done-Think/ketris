import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PreviewContractImportUseCase } from '@server/data-import/application/use-cases/preview-contract-import.use-case'
import { SpreadsheetImportForbiddenError } from '@server/data-import/domain/errors'
import type { UserRole } from '@server/auth/domain/user.entity'

import { spreadsheetBody } from '../../fixtures/spreadsheet-body'

const actor = { actorTenantId: 'tenant-1', actorId: 'owner-1', actorRole: 'OWNER' as UserRole }
const header =
  'Código do contrato;Código do imóvel;Tipo;Valor do aluguel;Dia de vencimento;Início;Término;' +
  'Índice de reajuste;Garantia;Nome do locador;CPF do locador;E-mail do locador;' +
  'Telefone do locador;Nome do locatário;CPF do locatário;E-mail do locatário;' +
  'Telefone do locatário;Nome do fiador;CPF do fiador;E-mail do fiador;Telefone do fiador;' +
  'Observações'
const owner = 'Ana Locadora;529.982.247-25;ana@example.test;(35) 99999-0000'
const tenant = 'Rui Locatário;111.444.777-35;rui@example.test;'
const guarantor = 'Gil Fiador;123.456.789-09;gil@example.test;'
const noGuarantor = ';;;'

describe('PreviewContractImportUseCase', () => {
  const useCase = new PreviewContractImportUseCase()

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reads Brazilian dates, values and labels into the contract with its parties', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'pt-BR',
      body: spreadsheetBody([
        header,
        `CTR-1;IMV-1;Residencial;2.500,00;10;01/03/2025;28/02/2027;IGP-M;Fiador;${owner};${tenant};${guarantor};Reajuste em março`,
      ]),
    })

    expect(rows).toEqual([
      {
        rowNumber: 2,
        label: 'CTR-1 · IMV-1 · Rui Locatário',
        data: {
          code: 'CTR-1',
          propertyCode: 'IMV-1',
          type: 'RESIDENTIAL',
          amount: 2500,
          dueDay: 10,
          startDate: '2025-03-01',
          endDate: '2027-02-28',
          adjustmentIndex: 'IGPM',
          guaranteeType: 'GUARANTOR',
          notes: 'Reajuste em março',
          owner: {
            name: 'Ana Locadora',
            cpf: '529.982.247-25',
            email: 'ana@example.test',
            phone: '(35) 99999-0000',
          },
          tenant: {
            name: 'Rui Locatário',
            cpf: '111.444.777-35',
            email: 'rui@example.test',
            phone: null,
          },
          guarantor: {
            name: 'Gil Fiador',
            cpf: '123.456.789-09',
            email: 'gil@example.test',
            phone: null,
          },
        },
        issues: [],
      },
    ])
  })

  it('accepts the English template and reports the row errors by spreadsheet column', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'en-US',
      body: spreadsheetBody([
        'Contract code,Property code,Type,Rent amount,Due day,Start date,End date,' +
          'Adjustment index,Guarantee,Landlord name,Landlord CPF,Landlord email,Landlord phone,' +
          'Tenant name,Tenant CPF,Tenant email,Tenant phone,Guarantor name,Guarantor CPF,' +
          'Guarantor email,Guarantor phone,Notes',
        'CTR-1,IMV-1,Commercial,1800,5,2025-01-01,2026-12-31,IPCA,Security deposit,Ana,52998224725,ana@example.test,,Rui,11144477735,rui@example.test,,,,,,',
        'CTR-2,IMV-2,Residential,1800,5,2024-01-01,2026-12-09,IPCA,Security deposit,Ana,52998224725,ana@example.test,,Rui,11144477735,rui@example.test,,,,,,',
        'CTR-3,IMV-3,Residential,1800,5,2025-01-01,2027-01-01,IPCA,Guarantor,Ana,52998224725,ana@example.test,,Rui,52998224725,rui@example.test,,,,,,',
        'CTR-4,IMV-4,Residential,1800,5,2025-01-01,2027-01-01,IPCA,Security deposit,Ana,52998224725,ana@example.test,,Rui,11144477735,rui@example.test,,Gil,,,,',
      ]),
    })

    expect(rows[0].data).toMatchObject({ type: 'COMMERCIAL', guaranteeType: 'DEPOSIT' })
    expect(rows[1]).toMatchObject({
      data: null,
      issues: [{ path: 'endDate', message: expect.stringContaining('already ended') }],
    })
    expect(rows[2].issues.map((issue) => issue.path).sort()).toEqual(['guarantorName', 'tenantCpf'])
    expect(rows[3].issues.map((issue) => issue.path).sort()).toEqual([
      'guarantorCpf',
      'guarantorEmail',
    ])
  })

  it('shows every invalid cell of the row at once and refuses a repeated contract code', async () => {
    const rows = await useCase.execute({
      ...actor,
      locale: 'pt-BR',
      body: spreadsheetBody([
        header,
        `CTR-1;IMV-1;Residencial;abc;40;31/02/2025;01/01/2027;IPCA;Caução;=HYPERLINK();000.000.000-00;ana@example.test;;${tenant};${noGuarantor};`,
        `CTR-2;IMV-2;Residencial;1000;5;01/01/2025;01/01/2027;IPCA;Caução;${owner};${tenant};${noGuarantor};`,
        `CTR-2;IMV-3;Residencial;1000;5;01/01/2025;01/01/2027;IPCA;Caução;${owner};${tenant};${noGuarantor};`,
      ]),
    })

    expect(rows[0].issues.map((issue) => issue.path).sort()).toEqual([
      'amount',
      'dueDay',
      'ownerCpf',
      'ownerName',
      'startDate',
    ])
    expect(rows[1].issues).toEqual([])
    expect(rows[2]).toMatchObject({
      label: 'CTR-2 · IMV-3 · Rui Locatário',
      data: null,
      issues: [{ path: 'code', message: expect.stringContaining('linha 3') }],
    })
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)('refuses %s', async (actorRole) => {
    await expect(
      useCase.execute({ ...actor, actorRole, locale: 'pt-BR', body: new Uint8Array() }),
    ).rejects.toThrow(SpreadsheetImportForbiddenError)
  })
})
