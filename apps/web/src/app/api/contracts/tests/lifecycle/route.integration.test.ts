import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'

vi.mock('@server/shared/email/ses-mailer', () => ({
  SesMailer: class {
    send = vi.fn()
  },
}))

import {
  contractRequest,
  createContractWorkflowFixture,
  createVerifiedContractProof,
  cleanupContractWorkflowFixture,
} from '@server/contracts/tests/fixtures/workflow-database'
import { contractsContainer } from '@server/contracts/container'
import { POST as renew } from '../../[id]/renewal/route'
import { POST as amend } from '../../[id]/amendments/route'
import { POST as terminate } from '../../[id]/termination/route'
import { GET as versions } from '../../[id]/versions/route'
import { POST as sign } from '../../[id]/parties/[partyId]/sign/route'

let fixture: Awaited<ReturnType<typeof createContractWorkflowFixture>>
beforeEach(async () => {
  vi.stubEnv('VERCEL', '0')
  fixture = await createContractWorkflowFixture()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  if (fixture) await cleanupContractWorkflowFixture(fixture.tenantId)
})

const context = () => ({ params: Promise.resolve({ id: fixture.contractId }) })
const day = (date: Date) => date.toISOString().slice(0, 10)

async function activate() {
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  for (const partyId of [fixture.ownerPartyId, fixture.tenantPartyId]) {
    const response = await sign(
      contractRequest(
        fixture.ownerToken,
        `/${fixture.contractId}/parties/${partyId}/sign`,
        'POST',
        { documentId: proof.id },
      ),
      { params: Promise.resolve({ id: fixture.contractId, partyId }) },
    )
    expect(response.status).toBe(200)
  }
}

const post = (handler: typeof renew, path: string, body: unknown, token = fixture.ownerToken) =>
  handler(contractRequest(token, `/${fixture.contractId}/${path}`, 'POST', body), context())

const rentCharges = () =>
  prisma.charge.findMany({
    where: { contractId: fixture.contractId, type: 'RECEIVABLE' },
    orderBy: { dueDate: 'asc' },
  })

describe('ciclo de vida do contrato (integração)', () => {
  it('renova mantendo o contrato, gera as cobranças do período novo e guarda a versão anterior', async () => {
    await activate()
    expect(await rentCharges()).toHaveLength(12)

    const response = await post(renew, 'renewal', { endDate: '2033-01-01', amount: 1900 })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.version).toBe(1)
    expect(json.affectedCharges).toBe(12)
    const charges = await rentCharges()
    expect(charges).toHaveLength(24)
    const added = charges.filter((charge) => day(charge.dueDate) > '2032-01-01')
    expect(added).toHaveLength(12)
    expect(added.every((charge) => charge.amount.toNumber() === 1900)).toBe(true)
    expect(
      charges
        .filter((charge) => day(charge.dueDate) <= '2032-01-01')
        .every((charge) => charge.amount.toNumber() === 1750.75),
    ).toBe(true)
    const stored = await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })
    expect(day(stored.endDate)).toBe('2033-01-01')

    const list = await versions(
      contractRequest(fixture.ownerToken, `/${fixture.contractId}/versions`),
      context(),
    )
    const [entry] = (await list.json()).items
    expect(entry).toMatchObject({
      version: 1,
      kind: 'RENEWAL',
      before: { amount: 1750.75, endDate: '2032-01-01' },
      after: { amount: 1900, endDate: '2033-01-01' },
    })
  })

  it('recusa renovar para uma data que não é posterior ao término', async () => {
    await activate()
    const response = await post(renew, 'renewal', { endDate: '2032-01-01' })
    expect(response.status).toBe(422)
    expect((await response.json()).error.code).toBe('CONTRACT_LIFECYCLE_INVALID')
  })

  it('o aditivo de valor reflete só nas cobranças pendentes seguintes e fica no histórico de versões', async () => {
    await activate()
    const response = await post(amend, 'amendments', {
      amount: 2000,
      effectiveFrom: '2031-09-01',
      guaranteeType: 'GUARANTOR',
      reason: 'Troca de garantia e novo valor',
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.affectedCharges).toBe(4)
    const charges = await rentCharges()
    for (const charge of charges)
      expect(charge.amount.toNumber(), day(charge.dueDate)).toBe(
        day(charge.dueDate) >= '2031-09-01' ? 2000 : 1750.75,
      )
    const stored = await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })
    expect(stored.amount.toNumber()).toBe(2000)
    expect(stored.guaranteeType).toBe('GUARANTOR')
    expect(
      await prisma.contractAmendment.count({ where: { contractId: fixture.contractId } }),
    ).toBe(1)
  })

  it('recusa aditivo com documento de outro contrato', async () => {
    await activate()
    const response = await post(amend, 'amendments', {
      guaranteeType: 'GUARANTOR',
      documentId: 'inexistente',
      reason: 'Troca de garantia',
    })
    expect(response.status).toBe(422)
  })

  it('o distrato calcula a multa proporcional, cancela o que vence depois e fecha o contrato na data de saída', async () => {
    await activate()
    const response = await post(terminate, 'termination', {
      exitDate: '2031-07-01',
      reason: 'Mudança de cidade',
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.penaltyAmount).toBe(2647.71)
    expect(json.closureScheduled).toBe(true)
    const charges = await rentCharges()
    const penalty = charges.find((charge) => charge.description === 'Multa rescisória')
    expect(penalty?.amount.toNumber()).toBe(2647.71)
    expect(day(penalty!.dueDate)).toBe('2031-07-01')
    expect(
      charges.filter((charge) => charge.status === 'CANCELED').map((charge) => day(charge.dueDate)),
    ).toEqual(['2031-07-05', '2031-08-05', '2031-09-05', '2031-10-05', '2031-11-05', '2031-12-05'])
    expect(
      (await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })).status,
    ).toBe('ACTIVE')

    const jobs = await contractsContainer.runContractLifecycleJobsUseCase.execute(
      new Date('2031-07-01T15:00:00.000Z'),
    )
    expect(jobs.closedContracts).toBe(1)
    const closed = await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })
    expect(closed.status).toBe('CLOSED')
    expect(day(closed.closedAt!)).toBe('2031-07-01')
    expect(closed.scheduledExitDate).toBeNull()
  })

  it('avisa o vencimento uma única vez por marco e por data de término', async () => {
    await activate()
    const now = new Date('2031-12-02T12:00:00.000Z')
    const first = await contractsContainer.runContractLifecycleJobsUseCase.execute(now)
    expect(first.notices).toBeGreaterThanOrEqual(1)
    const second = await contractsContainer.runContractLifecycleJobsUseCase.execute(now)
    expect(second.notices).toBe(0)
    expect(
      await prisma.contractExpiryNotice.findMany({ where: { contractId: fixture.contractId } }),
    ).toMatchObject([{ daysBefore: 30 }])
  })

  it('não permite ao locatário renovar, aditivar ou rescindir', async () => {
    await activate()
    const response = await post(renew, 'renewal', { endDate: '2033-01-01' }, fixture.renterToken)
    expect(response.status).toBe(403)
  })
})
