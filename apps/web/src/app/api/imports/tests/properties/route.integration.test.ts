import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST as preview } from '../../properties/preview/route'
import {
  createImportActor,
  createImportTenant,
  spreadsheetRequest,
} from '../fixtures/import-actors'

const previewUrl = 'http://localhost/api/imports/properties/preview'

describe('/api/imports/properties/preview (integração)', () => {
  let tenantId: string
  let ownerToken: string
  let agentToken: string
  let renterToken: string
  let propertyOwnerToken: string
  const ownerEmail = `dono-${randomUUID()}@example.test`
  const code = `IMV-${randomUUID()}`

  beforeAll(async () => {
    tenantId = (await createImportTenant('Importação de imóveis')).id
    ownerToken = (await createImportActor(tenantId, 'OWNER')).token
    agentToken = (await createImportActor(tenantId, 'AGENT')).token
    renterToken = (await createImportActor(tenantId, 'RENTER')).token
    propertyOwnerToken = (await createImportActor(tenantId, 'PROPERTY_OWNER')).token
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  it('previews the spreadsheet with the owner email and Brazilian values', async () => {
    const csv = [
      'Código;Título;Finalidade;Tipo;Valor;Rua;Número;Bairro;Cidade;UF;CEP;E-mail do proprietário',
      `${code};Apto;Aluguel;Apartamento;2.500,00;Rua A;10;Centro;Pouso Alegre;MG;37550-000;${ownerEmail}`,
    ].join('\n')

    const response = await preview(await spreadsheetRequest(previewUrl, csv, ownerToken))

    expect(response.status).toBe(200)
    expect((await response.json()).rows).toMatchObject([
      { rowNumber: 2, data: { code, price: 2500, zipCode: '37550000', ownerEmail }, issues: [] },
    ])
    expect(await prisma.property.count({ where: { tenantId } })).toBe(0)
  })

  it('refuses the other roles', async () => {
    const csv = [
      'Código;Título;Finalidade;Tipo;Valor;Rua;Número;Bairro;Cidade;UF;CEP',
      `${code};Apto;Aluguel;Apartamento;2.500,00;Rua A;10;Centro;Pouso Alegre;MG;37550-000`,
    ].join('\n')
    for (const token of [agentToken, renterToken, propertyOwnerToken]) {
      const response = await preview(await spreadsheetRequest(previewUrl, csv, token))

      expect(response.status).toBe(403)
    }
  })

  it('answers 401 without a token', async () => {
    const response = await preview(await spreadsheetRequest(previewUrl, 'Código\nIMV-1'))

    expect(response.status).toBe(401)
  })
})
