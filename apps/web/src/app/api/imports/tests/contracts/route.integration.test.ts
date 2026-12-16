import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST as preview } from '../../contracts/preview/route'
import {
  createImportActor,
  createImportTenant,
  spreadsheetRequest,
} from '../fixtures/import-actors'

const previewUrl = 'http://localhost/api/imports/contracts/preview'
const ownerCpf = '52998224725'
const tenantCpf = '11144477735'

function contractData(code: string, propertyCode: string) {
  return {
    code,
    propertyCode,
    type: 'RESIDENTIAL',
    amount: 2500,
    dueDay: 10,
    startDate: '2025-03-01',
    endDate: '2030-02-28',
    adjustmentIndex: 'IGPM',
    guaranteeType: 'DEPOSIT',
    notes: null,
    owner: { name: 'Ana Locadora', cpf: ownerCpf, email: 'ana@example.test', phone: null },
    tenant: { name: 'Rui Locatário', cpf: tenantCpf, email: 'rui@example.test', phone: null },
    guarantor: null,
  }
}

describe('/api/imports/contracts/preview (integration)', () => {
  let tenantId: string
  let ownerToken: string
  let agentToken: string
  const propertyCode = `IMV-${randomUUID()}`
  const code = `CTR-${randomUUID()}`

  beforeAll(async () => {
    tenantId = (await createImportTenant('Importação de contratos')).id
    ownerToken = (await createImportActor(tenantId, 'OWNER')).token
    agentToken = (await createImportActor(tenantId, 'AGENT')).token
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('previews the spreadsheet with Brazilian dates and values', async () => {
    const csv = [
      'Código do contrato;Código do imóvel;Tipo;Valor do aluguel;Dia de vencimento;Início;' +
        'Término;Índice de reajuste;Garantia;Nome do locador;CPF do locador;E-mail do locador;' +
        'Nome do locatário;CPF do locatário;E-mail do locatário',
      `${code};${propertyCode};Residencial;2.500,00;10;01/03/2025;28/02/2030;IGP-M;Caução;` +
        `Ana Locadora;${ownerCpf};ana@example.test;Rui Locatário;${tenantCpf};rui@example.test`,
    ].join('\n')

    const response = await preview(await spreadsheetRequest(previewUrl, csv, ownerToken))

    expect(response.status).toBe(200)
    expect((await response.json()).rows).toEqual([
      {
        rowNumber: 2,
        label: `${code} · ${propertyCode} · Rui Locatário`,
        data: contractData(code, propertyCode),
        issues: [],
      },
    ])
  })

  it('refuses an agent', async () => {
    const response = await preview(
      await spreadsheetRequest(previewUrl, 'Código do contrato\nCTR-1', agentToken),
    )

    expect(response.status).toBe(403)
  })
})
