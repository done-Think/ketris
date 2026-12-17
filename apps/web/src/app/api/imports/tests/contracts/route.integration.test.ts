import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '@server/db/prisma'
import { notificationEvents } from '@server/notifications/public/notify'
import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'

import { POST as commit } from '../../contracts/route'
import { POST as preview } from '../../contracts/preview/route'
import {
  createImportActor,
  createImportTenant,
  jsonRequest,
  spreadsheetRequest,
} from '../fixtures/import-actors'

const previewUrl = 'http://localhost/api/imports/contracts/preview'
const commitUrl = 'http://localhost/api/imports/contracts'
const ownerCpf = '52998224725'
const tenantCpf = '11144477735'
const leaseEndYear = new Date().getUTCFullYear() + 3

function contractRow(rowNumber: number, code: string, propertyCode: string) {
  return { rowNumber, ...contractData(code, propertyCode) }
}

function contractData(code: string, propertyCode: string) {
  return {
    code,
    propertyCode,
    type: 'RESIDENTIAL',
    amount: 2500,
    dueDay: 10,
    startDate: '2025-03-01',
    endDate: `${leaseEndYear}-02-28`,
    adjustmentIndex: 'IGPM',
    guaranteeType: 'DEPOSIT',
    notes: null,
    owner: { name: 'Ana Locadora', cpf: ownerCpf, email: 'ana@example.test', phone: null },
    tenant: { name: 'Rui Locatário', cpf: tenantCpf, email: 'rui@example.test', phone: null },
    guarantor: null,
  }
}

describe('/api/imports/contracts (integration)', () => {
  let tenantId: string
  let otherTenantId: string
  let ownerId: string
  let ownerToken: string
  let otherOwnerToken: string
  let agentToken: string
  let propertyId: string
  const propertyCode = `IMV-${randomUUID()}`
  const code = `CTR-${randomUUID()}`

  beforeAll(async () => {
    tenantId = (await createImportTenant('Importação de contratos')).id
    otherTenantId = (await createImportTenant('Outra imobiliária')).id
    const owner = await createImportActor(tenantId, 'OWNER')
    ownerId = owner.user.id
    ownerToken = owner.token
    otherOwnerToken = (await createImportActor(otherTenantId, 'OWNER')).token
    agentToken = (await createImportActor(tenantId, 'AGENT')).token
    propertyId = (
      await prisma.property.create({
        data: {
          tenantId,
          responsibleId: ownerId,
          title: 'Apartamento importado',
          type: 'APARTMENT',
          purpose: 'RENT',
          price: 2500,
          status: 'DRAFT',
        },
      })
    ).id
    await prisma.importRecord.create({
      data: { tenantId, kind: 'PROPERTY', externalKey: propertyCode, entityId: propertyId },
    })
  })

  afterAll(async () => {
    const tenants = { in: [tenantId, otherTenantId] }
    await prisma.charge.deleteMany({ where: { tenantId: tenants } })
    await prisma.contract.deleteMany({ where: { tenantId: tenants } })
    await prisma.tenant.deleteMany({ where: { id: tenants } })
    await prisma.$disconnect()
  })

  it('previews the spreadsheet with Brazilian dates and values', async () => {
    const csv = [
      'Código do contrato;Código do imóvel;Tipo;Valor do aluguel;Dia de vencimento;Início;' +
        'Término;Índice de reajuste;Garantia;Nome do locador;CPF do locador;E-mail do locador;' +
        'Nome do locatário;CPF do locatário;E-mail do locatário',
      `${code};${propertyCode};Residencial;2.500,00;10;01/03/2025;28/02/${leaseEndYear};IGP-M;Caução;` +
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

  it('creates the contract already active, with its charges and no signature request', async () => {
    const notify = vi.spyOn(notificationEvents, 'contractChanged')
    const row = { ...contractRow(2, code, propertyCode), amount: 2345.67 }
    const first = await commit(jsonRequest(commitUrl, { rows: [row] }, ownerToken))
    const record = await prisma.importRecord.findUniqueOrThrow({
      where: { tenantId_kind_externalKey: { tenantId, kind: 'CONTRACT', externalKey: code } },
    })
    const charges = await prisma.charge.findMany({
      where: { contractId: record.entityId },
      orderBy: { dueDate: 'asc' },
    })
    const again = await commit(jsonRequest(commitUrl, { rows: [row] }, ownerToken))

    expect((await first.json()).results).toEqual([{ rowNumber: 2, outcome: 'created', issues: [] }])
    expect((await again.json()).results).toEqual([
      { rowNumber: 2, outcome: 'existing', issues: [] },
    ])
    expect(notify).not.toHaveBeenCalled()
    const contract = await prisma.contract.findUniqueOrThrow({
      where: { id: record.entityId },
      include: {
        parties: { include: { signature: true } },
        sourceOpportunity: true,
        auditEvents: true,
      },
    })
    expect(contract).toMatchObject({
      tenantId,
      propertyId,
      status: 'ACTIVE',
      activatedAt: new Date('2025-03-01T15:00:00.000Z'),
      activatedById: ownerId,
      createdById: ownerId,
    })
    expect(contract.parties.map((party) => party.role).sort()).toEqual(['LANDLORD', 'RENTER'])
    expect(contract.parties.every((party) => party.signature === null)).toBe(true)
    expect(contract.parties.map((party) => party.cpf)).not.toContain(ownerCpf)
    expect(contract.sourceOpportunity).toMatchObject({
      status: 'ACCEPTED',
      responsibleId: ownerId,
      archivedById: ownerId,
      interestedEmail: 'rui@example.test',
    })
    expect(contract.sourceOpportunity.archivedAt).not.toBeNull()
    expect(contract.auditEvents.map((event) => event.action)).toEqual(['IMPORTED'])
    const today = calendarDateInTimeZone(new Date())
    const [firstCharge] = charges
    const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth()
    expect(firstCharge.dueDate >= today).toBe(true)
    expect(monthIndex(firstCharge.dueDate) - monthIndex(today)).toBeLessThanOrEqual(1)
    const lastDueDate = new Date(Date.UTC(leaseEndYear, 1, 10))
    expect(charges.at(-1)?.dueDate).toEqual(lastDueDate)
    expect(charges).toHaveLength(monthIndex(lastDueDate) - monthIndex(firstCharge.dueDate) + 1)
    expect(
      charges.every(
        (charge) =>
          charge.dueDate.getUTCDate() === 10 &&
          charge.dueDate.toISOString().endsWith('T00:00:00.000Z') &&
          charge.amount.toString() === '2345.67',
      ),
    ).toBe(true)
    expect(await prisma.charge.count({ where: { contractId: contract.id } })).toBe(charges.length)
    expect(await prisma.property.findUniqueOrThrow({ where: { id: propertyId } })).toMatchObject({
      status: 'RENTED',
    })
  })

  it('fails a second contract on the same property and frees its code', async () => {
    const otherCode = `CTR-${randomUUID()}`
    const response = await commit(
      jsonRequest(commitUrl, { rows: [contractRow(2, otherCode, propertyCode)] }, ownerToken),
    )

    expect((await response.json()).results).toMatchObject([
      {
        rowNumber: 2,
        outcome: 'failed',
        issues: [
          { path: '', code: 'CONTRACT_PROPERTY_HAS_ACTIVE_CONTRACT', message: expect.any(String) },
        ],
      },
    ])
    expect(await prisma.importRecord.count({ where: { tenantId, externalKey: otherCode } })).toBe(0)
    expect(await prisma.contract.count({ where: { tenantId } })).toBe(1)
  })

  it('does not find the property code of another tenant', async () => {
    const response = await commit(
      jsonRequest(commitUrl, { rows: [contractRow(2, code, propertyCode)] }, otherOwnerToken),
    )

    expect((await response.json()).results).toMatchObject([{ rowNumber: 2, outcome: 'failed' }])
    expect(await prisma.contract.count({ where: { tenantId: otherTenantId } })).toBe(0)
    expect(await prisma.importRecord.count({ where: { tenantId: otherTenantId } })).toBe(0)
  })

  it('refuses an agent', async () => {
    const response = await commit(
      jsonRequest(commitUrl, { rows: [contractRow(2, code, propertyCode)] }, agentToken),
    )

    expect(response.status).toBe(403)
  })
})
