import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { POST as commit } from '../../properties/route'
import { POST as preview } from '../../properties/preview/route'
import {
  createImportActor,
  createImportTenant,
  jsonRequest,
  spreadsheetRequest,
} from '../fixtures/import-actors'

const previewUrl = 'http://localhost/api/imports/properties/preview'
const commitUrl = 'http://localhost/api/imports/properties'

function propertyRow(rowNumber: number, code: string, ownerEmail: string | null) {
  return {
    rowNumber,
    code,
    title: `Imóvel ${code}`,
    purpose: 'RENT',
    type: 'APARTMENT',
    price: 2500,
    rentalPrice: null,
    condoFee: 500,
    propertyTax: null,
    bedrooms: 2,
    bathrooms: 1,
    parkingSpots: null,
    areaSqm: null,
    street: 'Rua A',
    number: '10',
    complement: null,
    neighborhood: 'Centro',
    city: 'Pouso Alegre',
    state: 'MG',
    zipCode: '37550000',
    ownerEmail,
    description: null,
  }
}

describe('/api/imports/properties (integração)', () => {
  let tenantId: string
  let otherTenantId: string
  let ownerId: string
  let ownerToken: string
  let otherOwnerToken: string
  let agentToken: string
  let ownerContactId: string
  const ownerEmail = `dono-${randomUUID()}@example.test`
  const code = `IMV-${randomUUID()}`

  beforeAll(async () => {
    tenantId = (await createImportTenant('Importação de imóveis')).id
    otherTenantId = (await createImportTenant('Outra imobiliária')).id
    const owner = await createImportActor(tenantId, 'OWNER')
    ownerId = owner.user.id
    ownerToken = owner.token
    otherOwnerToken = (await createImportActor(otherTenantId, 'OWNER')).token
    agentToken = (await createImportActor(tenantId, 'AGENT')).token
    ownerContactId = (
      await prisma.contact.create({
        data: { tenantId, name: 'Dono', email: ownerEmail, type: 'OWNER' },
      })
    ).id
  })

  afterAll(async () => {
    await prisma.property.deleteMany({ where: { tenantId: { in: [tenantId, otherTenantId] } } })
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, otherTenantId] } } })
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
  })

  it('creates the property once, linked to the owner contact and without coordinates', async () => {
    const first = await commit(
      jsonRequest(commitUrl, { rows: [propertyRow(2, code, ownerEmail)] }, ownerToken),
    )
    const again = await commit(
      jsonRequest(commitUrl, { rows: [propertyRow(2, code, ownerEmail)] }, ownerToken),
    )

    expect((await first.json()).results).toEqual([{ rowNumber: 2, outcome: 'created', issues: [] }])
    expect((await again.json()).results).toEqual([
      { rowNumber: 2, outcome: 'existing', issues: [] },
    ])
    const record = await prisma.importRecord.findUniqueOrThrow({
      where: { tenantId_kind_externalKey: { tenantId, kind: 'PROPERTY', externalKey: code } },
    })
    const property = await prisma.property.findUniqueOrThrow({
      where: { id: record.entityId },
      include: { address: true },
    })
    expect(record.createdById).toBe(ownerId)
    expect(property).toMatchObject({
      tenantId,
      ownerContactId,
      responsibleId: ownerId,
      status: 'DRAFT',
      title: `Imóvel ${code}`,
    })
    expect(property.address).toMatchObject({ zipCode: '37550000', latitude: null })
    expect(await prisma.property.count({ where: { tenantId, title: `Imóvel ${code}` } })).toBe(1)
  })

  it('keeps the same code apart in another tenant and refuses its owner contact', async () => {
    const response = await commit(
      jsonRequest(commitUrl, { rows: [propertyRow(2, code, ownerEmail)] }, otherOwnerToken),
    )

    expect((await response.json()).results).toMatchObject([{ rowNumber: 2, outcome: 'failed' }])
    expect(await prisma.property.count({ where: { tenantId: otherTenantId } })).toBe(0)
    expect(await prisma.importRecord.count({ where: { tenantId: otherTenantId } })).toBe(0)

    const withoutOwner = await commit(
      jsonRequest(commitUrl, { rows: [propertyRow(2, code, null)] }, otherOwnerToken),
    )
    expect((await withoutOwner.json()).results).toMatchObject([{ outcome: 'created' }])
  })

  it('refuses an agent', async () => {
    const response = await commit(
      jsonRequest(commitUrl, { rows: [propertyRow(2, `IMV-${randomUUID()}`, null)] }, agentToken),
    )

    expect(response.status).toBe(403)
  })
})
