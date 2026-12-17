import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@server/db/prisma'

const { send } = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('@server/shared/email/ses-mailer', () => ({
  SesMailer: class {
    send = send
  },
}))

import {
  contractRequest,
  createContractWorkflowFixture,
  createVerifiedContractProof,
  cleanupContractWorkflowFixture,
} from '@server/contracts/tests/fixtures/workflow-database'
import { POST as adjust } from '../../[id]/rent-adjustment/route'
import { POST as sign } from '../../[id]/parties/[partyId]/sign/route'
import { GET as history } from '../../[id]/history/route'

let fixture: Awaited<ReturnType<typeof createContractWorkflowFixture>>
beforeEach(async () => {
  vi.stubEnv('VERCEL', '0')
  send.mockReset().mockResolvedValue(undefined)
  fixture = await createContractWorkflowFixture()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  if (fixture) await cleanupContractWorkflowFixture(fixture.tenantId)
})

const context = () => ({ params: Promise.resolve({ id: fixture.contractId }) })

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

const adjustWith = (body: unknown, token = fixture.ownerToken) =>
  adjust(contractRequest(token, `/${fixture.contractId}/rent-adjustment`, 'POST', body), context())

const dueDay = (date: Date) => date.toISOString().slice(0, 10)

describe('POST /api/contracts/{id}/rent-adjustment (integration)', () => {
  it('adjusts the contract and only the pending charges from the effective date, notifies the parties and records the history', async () => {
    await activate()
    const charges = await prisma.charge.findMany({
      where: { contractId: fixture.contractId },
      orderBy: { dueDate: 'asc' },
    })
    expect(charges).toHaveLength(12)
    const paid = charges.find((charge) => dueDay(charge.dueDate) === '2031-07-05')!
    await prisma.charge.update({ where: { id: paid.id }, data: { status: 'PAID' } })

    const response = await adjustWith({
      amount: 1900,
      effectiveFrom: '2031-06-01',
      reason: 'IPCA acumulado de 4,62%',
      locale: 'pt-BR',
    })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.contract.amount).toBe(1900)
    expect(json.adjustedCharges).toBe(6)
    expect(json.emailsNotSent).toBe(0)
    const stored = await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })
    expect(stored.amount.toNumber()).toBe(1900)

    const after = await prisma.charge.findMany({
      where: { contractId: fixture.contractId },
      orderBy: { dueDate: 'asc' },
    })
    for (const charge of after) {
      const date = dueDay(charge.dueDate)
      const adjusted = date >= '2031-06-01' && charge.id !== paid.id
      expect(charge.amount.toNumber(), date).toBe(adjusted ? 1900 : 1750.75)
    }
    expect(
      await prisma.chargeAuditEvent.count({
        where: { tenantId: fixture.tenantId, action: 'UPDATED', changedFields: { has: 'amount' } },
      }),
    ).toBe(6)

    expect(send).toHaveBeenCalledTimes(2)
    const recipients = send.mock.calls.map(([mail]) => mail.to).sort()
    expect(recipients).toContain('owner@example.test')
    expect(send.mock.calls[0][0].subject).toContain('reajustado')
    expect(send.mock.calls[0][0].text).toContain('IPCA acumulado de 4,62%')

    const events = await history(
      contractRequest(fixture.ownerToken, `/${fixture.contractId}/history`),
      context(),
    )
    const entries = (await events.json()).items as { changedFields: string[]; reason: string }[]
    expect(entries.find((entry) => entry.changedFields.includes('amount'))?.reason).toContain(
      'Reajuste do aluguel',
    )
  })

  it('keeps the rent adjustment when the e-mail delivery fails and reports how many were not sent', async () => {
    await activate()
    send.mockRejectedValue(new Error('SES indisponível'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const response = await adjustWith({ amount: 1900, effectiveFrom: '2031-02-01' })
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json.emailsNotSent).toBe(2)
    expect(
      (
        await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })
      ).amount.toNumber(),
    ).toBe(1900)
  })

  it('refuses a contract that is not active yet, without changing anything or sending e-mail', async () => {
    const response = await adjustWith({ amount: 1900, effectiveFrom: '2031-02-01' })
    expect(response.status).toBe(409)
    expect((await response.json()).error.code).toBe('CONTRACT_RENT_ADJUSTMENT_NOT_ALLOWED')
    expect(send).not.toHaveBeenCalled()
  })

  it.each([
    ['the amount equals the current one', { amount: 1750.75, effectiveFrom: '2031-02-01' }],
    ['the effective date is before the start', { amount: 1900, effectiveFrom: '2030-12-31' }],
    ['the effective date is after the end', { amount: 1900, effectiveFrom: '2032-01-02' }],
  ])('refuses when %s', async (_name, body) => {
    await activate()
    const response = await adjustWith(body)
    expect(response.status).toBe(422)
    expect((await response.json()).error.code).toBe('CONTRACT_RENT_ADJUSTMENT_INVALID')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses an invalid amount', async () => {
    await activate()
    expect((await adjustWith({ amount: 0, effectiveFrom: '2031-02-01' })).status).toBe(400)
    expect((await adjustWith({ amount: 1900.123, effectiveFrom: '2031-02-01' })).status).toBe(400)
  })

  it('lets neither the renter nor a broker who is not responsible adjust the rent', async () => {
    await activate()
    expect(
      (await adjustWith({ amount: 1900, effectiveFrom: '2031-02-01' }, fixture.renterToken)).status,
    ).toBe(403)
    expect(
      (await adjustWith({ amount: 1900, effectiveFrom: '2031-02-01' }, fixture.agentToken)).status,
    ).toBe(404)
    expect(send).not.toHaveBeenCalled()
  })
})
