import { randomUUID } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import {
  cleanupContractWorkflowFixture,
  contractRequest,
  createContractWorkflowFixture,
  createSecondContractForProperty,
} from '@server/contracts/tests/fixtures/workflow-database'
import { propertyResponsibleId } from '@server/shared/tests/fixtures/property-responsible'

import { PATCH, GET as getContract } from '../../[id]/route'
import { POST as createContract } from '../../route'

let fixture: Awaited<ReturnType<typeof createContractWorkflowFixture>>

beforeEach(async () => {
  fixture = await createContractWorkflowFixture()
})

afterEach(async () => {
  if (fixture) await cleanupContractWorkflowFixture(fixture.tenantId)
})

function context(id = fixture.contractId) {
  return { params: Promise.resolve({ id }) }
}

async function readContract(id = fixture.contractId) {
  const response = await getContract(contractRequest(fixture.ownerToken, '/' + id), context(id))
  expect(response.status).toBe(200)
  return (await response.json()).contract
}

async function saveDefaults(lateFeeRate: number, monthlyInterestRate: number) {
  await prisma.agencyLateFeeSettings.create({
    data: { tenantId: fixture.tenantId, lateFeeRate, monthlyInterestRate },
  })
}

async function createWith(body: Record<string, unknown>) {
  const opportunity = await prisma.opportunity.create({
    data: {
      tenantId: fixture.tenantId,
      propertyId: fixture.propertyId,
      responsibleId: await propertyResponsibleId(prisma, fixture.propertyId),
      interestedName: 'Interessado',
      interestedEmail: randomUUID() + '@example.test',
      status: 'ACCEPTED',
      proposedValue: 2000,
    },
  })
  const response = await createContract(
    contractRequest(fixture.ownerToken, '', 'POST', {
      ...fixture.editBody,
      opportunityId: opportunity.id,
      ...body,
    }),
  )
  return response
}

describe('multa e juros do contrato (integração)', () => {
  it('contrato criado antes de a conta definir o padrão fica sem taxas próprias', async () => {
    const row = await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })

    expect(row.lateFeeRate).toBeNull()
    expect(row.monthlyInterestRate).toBeNull()
  })

  it('contrato novo copia o padrão do momento e não muda quando o padrão muda depois', async () => {
    await saveDefaults(2, 1)
    const second = await createSecondContractForProperty(fixture)
    await prisma.agencyLateFeeSettings.update({
      where: { tenantId: fixture.tenantId },
      data: { lateFeeRate: 10, monthlyInterestRate: 5 },
    })

    const row = await prisma.contract.findUniqueOrThrow({ where: { id: second.contractId } })
    expect(row.lateFeeRate?.toNumber()).toBe(2)
    expect(row.monthlyInterestRate?.toNumber()).toBe(1)
  })

  it('usa as taxas enviadas no cadastro e aceita nulo para seguir o padrão', async () => {
    await saveDefaults(2, 1)

    const own = await createWith({ lateFeeRate: 5.5, monthlyInterestRate: 0.5 })
    expect(own.status).toBe(201)
    expect((await own.json()).contract).toMatchObject({
      lateFeeRate: 5.5,
      monthlyInterestRate: 0.5,
    })

    const following = await createWith({ lateFeeRate: null, monthlyInterestRate: null })
    expect(following.status).toBe(201)
    expect((await following.json()).contract).toMatchObject({
      lateFeeRate: null,
      monthlyInterestRate: null,
    })
  })

  it('recusa taxas fora da faixa no cadastro', async () => {
    expect((await createWith({ lateFeeRate: 21 })).status).toBe(400)
    expect((await createWith({ monthlyInterestRate: 10.01 })).status).toBe(400)
  })

  it('edita as taxas antes da assinatura, registra no histórico e mantém quando o pedido não traz', async () => {
    const edited = await PATCH(
      contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', {
        ...fixture.editBody,
        lateFeeRate: 2,
        monthlyInterestRate: 1,
      }),
      context(),
    )
    expect(edited.status).toBe(200)
    const audit = await prisma.contractAuditEvent.findFirstOrThrow({
      where: { contractId: fixture.contractId, action: 'UPDATED' },
      orderBy: { createdAt: 'desc' },
    })
    expect(audit.changedFields).toEqual(['lateFeeRate', 'monthlyInterestRate'])

    const untouched = await PATCH(
      contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', {
        ...fixture.editBody,
        amount: 1800,
      }),
      context(),
    )
    expect(untouched.status).toBe(200)
    const contract = await readContract()
    expect(contract).toMatchObject({ amount: 1800, lateFeeRate: 2, monthlyInterestRate: 1 })
  })
})
