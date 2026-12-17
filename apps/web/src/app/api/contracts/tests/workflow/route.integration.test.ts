import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { prisma } from '@server/db/prisma'
import {
  contractRequest,
  createContractWorkflowFixture,
  createSecondContractForProperty,
  createVerifiedContractProof,
  cleanupContractWorkflowFixture,
} from '@server/contracts/tests/fixtures/workflow-database'
import { PATCH, GET as getContract } from '../../[id]/route'
import { POST as sign } from '../../[id]/parties/[partyId]/sign/route'
import { POST as cancel } from '../../[id]/cancel/route'
import { POST as close } from '../../[id]/close/route'
import { GET as history } from '../../[id]/history/route'
import { POST as link } from '../../[id]/parties/[partyId]/link-user/route'

let fixture: Awaited<ReturnType<typeof createContractWorkflowFixture>>
beforeEach(async () => {
  vi.stubEnv('VERCEL', '0')
  fixture = await createContractWorkflowFixture()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  if (fixture) await cleanupContractWorkflowFixture(fixture.tenantId)
})
function context() {
  return { params: Promise.resolve({ id: fixture.contractId }) }
}
function partyContext(partyId: string) {
  return { params: Promise.resolve({ id: fixture.contractId, partyId }) }
}
async function signAll() {
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  for (const partyId of [fixture.ownerPartyId, fixture.tenantPartyId]) {
    const response = await sign(
      contractRequest(
        fixture.ownerToken,
        '/' + fixture.contractId + '/parties/' + partyId + '/sign',
        'POST',
        { documentId: proof.id },
      ),
      partyContext(partyId),
    )
    expect(response.status).toBe(200)
  }
  return proof
}

it('keeps cents, protects the CPFs and records who created it', async () => {
  const row = await prisma.contract.findUniqueOrThrow({
    where: { id: fixture.contractId },
    include: { parties: true },
  })
  expect(row.amount.toNumber()).toBe(1750.75)
  expect(row.createdById).toBe(fixture.actorId)
  expect(row.parties.every((party) => party.cpf.startsWith('enc:v1:'))).toBe(true)
  const response = await getContract(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId),
    context(),
  )
  expect(response.status).toBe(200)
  const body = await response.json()
  expect(
    body.contract.parties.find((party: { role: string }) => party.role === 'LANDLORD').cpf,
  ).toBe('52998224725')
  const records = await prisma.contractAuditEvent.findMany({
    where: { contractId: fixture.contractId },
  })
  expect(records).toHaveLength(1)
  expect(records[0]).toMatchObject({ action: 'CREATED', actorUserId: fixture.actorId })
})

it('refuses with 400 an edit that leaves landlord and renter with the same CPF', async () => {
  const response = await PATCH(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', {
      ...fixture.editBody,
      tenant: { ...fixture.editBody.tenant, cpf: fixture.editBody.owner.cpf },
    }),
    context(),
  )
  const json = await response.json()

  expect(response.status).toBe(400)
  expect(json.error.issues).toEqual(
    expect.arrayContaining([expect.objectContaining({ path: 'tenant.cpf' })]),
  )
})

it('edits before the first signature, keeps the unchanged parties and requires a PDF of the new revision', async () => {
  const oldProof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  const before = await prisma.contractParty.findMany({
    where: { contractId: fixture.contractId },
    orderBy: { id: 'asc' },
  })
  const response = await PATCH(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', {
      ...fixture.editBody,
      amount: 1800.25,
      notes: 'Observação atualizada',
    }),
    context(),
  )
  expect(response.status).toBe(200)
  const result = await response.json()
  expect(result.contract.amount).toBe(1800.25)
  expect(result.contract.dataRevision).toBe(1)
  expect(
    await prisma.contractParty.findMany({
      where: { contractId: fixture.contractId },
      orderBy: { id: 'asc' },
    }),
  ).toEqual(before)
  const stale = await sign(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId + '/parties/x/sign', 'POST', {
      documentId: oldProof.id,
    }),
    partyContext(fixture.ownerPartyId),
  )
  expect(stale.status).toBe(409)
  expect((await stale.json()).error.code).toBe('CONTRACT_DOCUMENT_OUTDATED')
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  const signed = await sign(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId + '/parties/x/sign', 'POST', {
      documentId: proof.id,
    }),
    partyContext(fixture.ownerPartyId),
  )
  expect(signed.status).toBe(200)
  expect(await prisma.contractDocument.count({ where: { contractId: fixture.contractId } })).toBe(2)
  expect(
    (
      await PATCH(
        contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', {
          ...fixture.editBody,
          amount: 1900,
        }),
        context(),
      )
    ).status,
  ).toBe(409)
})

it('does not invalidate the document when saving without changes and revokes the link when the e-mail changes', async () => {
  expect(
    (
      await link(
        contractRequest(fixture.ownerToken, '/link', 'POST', {
          email: fixture.editBody.tenant.email,
        }),
        partyContext(fixture.tenantPartyId),
      )
    ).status,
  ).toBe(200)
  const noChange = await PATCH(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', fixture.editBody),
    context(),
  )
  expect(noChange.status).toBe(200)
  expect((await noChange.json()).contract.dataRevision).toBe(0)
  const edited = await PATCH(
    contractRequest(fixture.ownerToken, '/' + fixture.contractId, 'PATCH', {
      ...fixture.editBody,
      tenant: { ...fixture.editBody.tenant, email: 'new-person@example.test' },
    }),
    context(),
  )
  expect(edited.status).toBe(200)
  expect(
    (await prisma.contractParty.findUniqueOrThrow({ where: { id: fixture.tenantPartyId } })).userId,
  ).toBeNull()
  expect(
    (await getContract(contractRequest(fixture.renterToken, '/' + fixture.contractId), context()))
      .status,
  ).toBe(404)
})

it('requires a reason, cancels without deleting charges and prevents reactivation through manual recording', async () => {
  expect(
    (await cancel(contractRequest(fixture.ownerToken, '/cancel', 'POST', {}), context())).status,
  ).toBe(400)
  const charge = await prisma.charge.create({
    data: {
      tenantId: fixture.tenantId,
      contractId: fixture.contractId,
      code: 'WORKFLOW-' + randomUUID(),
      type: 'RECEIVABLE',
      amount: 500,
      dueDate: new Date('2031-01-01'),
      status: 'PENDING',
    },
  })
  const response = await cancel(
    contractRequest(fixture.ownerToken, '/cancel', 'POST', { reason: 'Negociação cancelada' }),
    context(),
  )
  expect(response.status).toBe(200)
  const body = await response.json()
  expect(body.contract).toMatchObject({
    status: 'CANCELED',
    cancellationReason: 'Negociação cancelada',
    cancelledBy: { id: fixture.actorId },
  })
  expect(body.contract.cancelledAt).toEqual(expect.any(String))
  expect(await prisma.charge.findUnique({ where: { id: charge.id } })).toEqual(charge)
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  expect(
    (
      await sign(
        contractRequest(fixture.ownerToken, '/sign', 'POST', { documentId: proof.id }),
        partyContext(fixture.ownerPartyId),
      )
    ).status,
  ).toBe(409)
})

it('records the signature as manual with evidence, activates at the end and closes without deleting the financial records', async () => {
  const proof = await signAll()
  const signatures = await prisma.contractSignature.findMany({
    where: { contractParty: { contractId: fixture.contractId } },
  })
  expect(
    signatures.every(
      (signature) =>
        signature.method === 'MANUAL' &&
        signature.documentId === proof.id &&
        signature.documentSha256 === proof.sha256 &&
        signature.registeredIp === null &&
        signature.registeredUserAgent === 'Contracts integration',
    ),
  ).toBe(true)
  const charges = await prisma.charge.findMany({ where: { contractId: fixture.contractId } })
  expect(charges).toHaveLength(12)
  expect(charges.every((charge) => charge.amount.toNumber() === 1750.75)).toBe(true)
  const dueDates = charges.map((charge) => charge.dueDate.toISOString().slice(0, 10)).sort()
  expect(dueDates[0]).toBe('2031-01-05')
  expect(dueDates[11]).toBe('2031-12-05')
  const response = await close(
    contractRequest(fixture.ownerToken, '/close', 'POST', { reason: 'Locação encerrada' }),
    context(),
  )
  expect(response.status).toBe(200)
  expect((await response.json()).contract.status).toBe('CLOSED')
  const property = await prisma.property.findUniqueOrThrow({ where: { id: fixture.propertyId } })
  expect(property.status).toBe('INACTIVE')
  expect(property.publishedAt).toEqual(new Date('2020-01-01'))
  expect(await prisma.charge.findMany({ where: { contractId: fixture.contractId } })).toEqual(
    charges,
  )
  const audits = await prisma.contractAuditEvent.findMany({
    where: { contractId: fixture.contractId },
  })
  expect(audits.map((audit) => audit.action)).toEqual(
    expect.arrayContaining(['CREATED', 'MANUAL_SIGNATURE_REGISTERED', 'CLOSED']),
  )
})

it('keeps Vendido when closing sale contracts', async () => {
  await prisma.property.update({ where: { id: fixture.propertyId }, data: { purpose: 'SALE' } })
  await signAll()
  expect(
    (
      await close(
        contractRequest(fixture.ownerToken, '/close', 'POST', { reason: 'Venda concluída' }),
        context(),
      )
    ).status,
  ).toBe(200)
  expect(
    (await prisma.property.findUniqueOrThrow({ where: { id: fixture.propertyId } })).status,
  ).toBe('SOLD')
})

it('applies the current permissions to edit and history without exposing technical evidence', async () => {
  expect(
    (
      await PATCH(
        contractRequest(fixture.agentToken, '/edit', 'PATCH', fixture.editBody),
        context(),
      )
    ).status,
  ).toBe(404)
  expect(
    (
      await PATCH(
        contractRequest(fixture.renterToken, '/edit', 'PATCH', fixture.editBody),
        context(),
      )
    ).status,
  ).toBe(403)
  expect((await history(contractRequest(fixture.agentToken, '/history'), context())).status).toBe(
    404,
  )
  const response = await history(
    contractRequest(fixture.ownerToken, '/history?page=1&pageSize=1'),
    context(),
  )
  expect(response.status).toBe(200)
  const body = await response.json()
  expect(body.items).toHaveLength(1)
  expect(body.items[0].actor).toMatchObject({ id: fixture.actorId, name: 'Gestora' })
  expect(JSON.stringify(body)).not.toContain('52998224725')
  expect(JSON.stringify(body)).not.toContain('98765432100')
  expect(JSON.stringify(body)).not.toContain('registeredIp')
  expect(JSON.stringify(body)).not.toContain('objectKey')
  expect((await history(contractRequest(fixture.renterToken, '/history'), context())).status).toBe(
    404,
  )
})

it('refuses manual recording without a PDF or by a renter and stores only the trusted IP', async () => {
  expect(
    (
      await sign(
        contractRequest(fixture.ownerToken, '/sign', 'POST', {}),
        partyContext(fixture.ownerPartyId),
      )
    ).status,
  ).toBe(400)
  expect(
    (
      await sign(
        contractRequest(fixture.ownerToken, '/sign', 'POST', { documentId: 'missing' }),
        partyContext(fixture.ownerPartyId),
      )
    ).status,
  ).toBe(404)
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  expect(
    (
      await sign(
        contractRequest(fixture.renterToken, '/sign', 'POST', { documentId: proof.id }),
        partyContext(fixture.ownerPartyId),
      )
    ).status,
  ).toBe(403)
  vi.stubEnv('VERCEL', '1')
  const request = contractRequest(fixture.ownerToken, '/sign', 'POST', { documentId: proof.id })
  request.headers.set('x-vercel-forwarded-for', '203.0.113.27')
  expect((await sign(request, partyContext(fixture.ownerPartyId))).status).toBe(200)
  expect(
    (
      await prisma.contractSignature.findUniqueOrThrow({
        where: { contractPartyId: fixture.ownerPartyId },
      })
    ).registeredIp,
  ).toBe('203.0.113.27')
})

it('serializes edit and first signature to prevent the use of an outdated PDF', async () => {
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  const responses = await Promise.all([
    PATCH(
      contractRequest(fixture.ownerToken, '/edit', 'PATCH', {
        ...fixture.editBody,
        amount: 1800.25,
      }),
      context(),
    ),
    sign(
      contractRequest(fixture.ownerToken, '/sign', 'POST', { documentId: proof.id }),
      partyContext(fixture.ownerPartyId),
    ),
  ])
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
  const contract = await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })
  const signed = await prisma.contractSignature.count({
    where: { contractParty: { contractId: fixture.contractId }, status: 'SIGNED' },
  })
  expect(signed).toBe(contract.dataRevision === 0 ? 1 : 0)
})

it('activates and generates the charges only once when the last two signatures arrive together', async () => {
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  const responses = await Promise.all(
    [fixture.ownerPartyId, fixture.tenantPartyId].map((partyId) =>
      sign(
        contractRequest(fixture.ownerToken, '/sign', 'POST', { documentId: proof.id }),
        partyContext(partyId),
      ),
    ),
  )
  expect(responses.map((response) => response.status)).toEqual([200, 200])
  expect(
    (await prisma.contract.findUniqueOrThrow({ where: { id: fixture.contractId } })).status,
  ).toBe('ACTIVE')
  expect(await prisma.charge.count({ where: { contractId: fixture.contractId } })).toBe(12)
})

async function signParty(contractId: string, partyId: string, documentId: string) {
  return sign(
    contractRequest(
      fixture.ownerToken,
      '/' + contractId + '/parties/' + partyId + '/sign',
      'POST',
      {
        documentId,
      },
    ),
    { params: Promise.resolve({ id: contractId, partyId }) },
  )
}

it('refuses with 409 to activate a second contract on a property that already has an active contract', async () => {
  await signAll()
  const second = await createSecondContractForProperty(fixture)
  const proof = await createVerifiedContractProof(second.contractId, fixture.actorId)
  expect((await signParty(second.contractId, second.ownerPartyId, proof.id)).status).toBe(200)
  const response = await signParty(second.contractId, second.tenantPartyId, proof.id)
  expect(response.status).toBe(409)
  expect((await response.json()).error.code).toBe('CONTRACT_PROPERTY_HAS_ACTIVE_CONTRACT')
  const contracts = await prisma.contract.findMany({
    where: { propertyId: fixture.propertyId },
    select: { id: true, status: true },
  })
  expect(contracts.filter((contract) => contract.status === 'ACTIVE')).toEqual([
    { id: fixture.contractId, status: 'ACTIVE' },
  ])
  expect(await prisma.charge.count({ where: { contractId: second.contractId } })).toBe(0)
  expect(
    await prisma.contractSignature.count({
      where: { contractPartyId: second.tenantPartyId, status: 'SIGNED' },
    }),
  ).toBe(0)
})

it('activates exactly one contract when two contracts of the same property complete together', async () => {
  const second = await createSecondContractForProperty(fixture)
  const firstProof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  const secondProof = await createVerifiedContractProof(second.contractId, fixture.actorId)
  expect((await signParty(fixture.contractId, fixture.ownerPartyId, firstProof.id)).status).toBe(
    200,
  )
  expect((await signParty(second.contractId, second.ownerPartyId, secondProof.id)).status).toBe(200)
  const responses = await Promise.all([
    signParty(fixture.contractId, fixture.tenantPartyId, firstProof.id),
    signParty(second.contractId, second.tenantPartyId, secondProof.id),
  ])
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
  expect(
    await prisma.contract.count({ where: { propertyId: fixture.propertyId, status: 'ACTIVE' } }),
  ).toBe(1)
  expect(
    await prisma.charge.count({ where: { contract: { propertyId: fixture.propertyId } } }),
  ).toBe(12)
})

it('shows the renter only their own CPF and keeps every CPF for the agency', async () => {
  await prisma.contractParty.update({
    where: { id: fixture.tenantPartyId },
    data: { userId: fixture.renterId },
  })
  const asRenter = await getContract(contractRequest(fixture.renterToken, ''), context())
  expect(asRenter.status).toBe(200)
  const renterView = (await asRenter.json()).contract.parties as { role: string; cpf: string }[]
  expect(renterView.find((party) => party.role === 'LANDLORD')?.cpf).toBe('***.***.***-25')
  expect(renterView.find((party) => party.role === 'RENTER')?.cpf).toBe('98765432100')
  const asAgency = await getContract(contractRequest(fixture.ownerToken, ''), context())
  const agencyView = (await asAgency.json()).contract.parties as { role: string; cpf: string }[]
  expect(agencyView.find((party) => party.role === 'LANDLORD')?.cpf).toBe('52998224725')
})
