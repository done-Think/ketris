import { randomUUID } from 'node:crypto'

import type { PropertyPurpose } from '@prisma/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import { calendarDateInTimeZone } from '@shared/contracts/time/time-zone-calendar'
import { importActiveContract } from '../../public/contract-import'

const party = (name: string, cpf: string) => ({
  name,
  cpf,
  email: `${randomUUID()}@example.test`,
  phone: null,
})

describe('PrismaImportedContractRepository (integration)', () => {
  let tenantId: string
  let ownerId: string

  beforeAll(async () => {
    tenantId = (
      await prisma.tenant.create({
        data: { name: 'Contratos importados', slug: `imported-contracts-${randomUUID()}` },
      })
    ).id
    ownerId = (
      await prisma.user.create({
        data: {
          tenantId,
          name: 'Gestora',
          email: `${randomUUID()}@example.test`,
          passwordHash: 'test-only',
          role: 'OWNER',
          membershipApprovedAt: new Date(),
        },
      })
    ).id
  })

  afterAll(async () => {
    await prisma.charge.deleteMany({ where: { tenantId } })
    await prisma.contract.deleteMany({ where: { tenantId } })
    await prisma.tenant.deleteMany({ where: { id: tenantId } })
    await prisma.$disconnect()
  })

  async function importOn(purpose: PropertyPurpose, startDate: Date, endDate: Date) {
    const property = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: ownerId,
        title: `Imóvel ${randomUUID()}`,
        type: 'APARTMENT',
        purpose,
        price: 2345.67,
        status: 'DRAFT',
      },
    })
    const contractId = await importActiveContract({
      actorTenantId: tenantId,
      actorId: ownerId,
      actorRole: 'OWNER',
      propertyId: property.id,
      amount: 2345.67,
      type: 'RESIDENTIAL',
      dueDay: 10,
      startDate,
      endDate,
      adjustmentIndex: 'IGPM',
      guaranteeType: 'DEPOSIT',
      notes: null,
      owner: party('Ana Locadora', '52998224725'),
      tenant: party('Rui Locatário', '11144477735'),
      guarantor: null,
    })
    const contract = await prisma.contract.findUniqueOrThrow({
      where: { id: contractId },
      include: { charges: { orderBy: { dueDate: 'asc' } }, property: true },
    })
    return contract
  }

  it('activates a contract that started in the past on its start day in São Paulo', async () => {
    const contract = await importOn(
      'RENT',
      new Date('2025-03-01T00:00:00.000Z'),
      new Date('2030-02-28T00:00:00.000Z'),
    )

    expect(contract.activatedAt).toEqual(new Date('2025-03-01T15:00:00.000Z'))
    expect(contract.property.status).toBe('RENTED')
  })

  it('activates a contract that starts in the future now, with the first rent in its start month', async () => {
    const today = calendarDateInTimeZone(new Date())
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 1))
    const end = new Date(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), 0))
    const before = new Date()

    const contract = await importOn('RENT', start, end)

    expect(contract.activatedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime())
    expect(contract.activatedAt!.getTime()).toBeLessThanOrEqual(Date.now())
    expect(contract.charges[0].dueDate).toEqual(
      new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 10)),
    )
    expect(contract.charges).toHaveLength(12)
  })

  it('follows the manual activation for a property for sale and rent: sold, one charge', async () => {
    const contract = await importOn(
      'BOTH',
      new Date('2025-03-01T00:00:00.000Z'),
      new Date('2030-02-28T00:00:00.000Z'),
    )

    expect(contract.property.status).toBe('SOLD')
    expect(contract.charges).toHaveLength(1)
    expect(contract.charges[0].amount.toString()).toBe('2345.67')
  })
})
