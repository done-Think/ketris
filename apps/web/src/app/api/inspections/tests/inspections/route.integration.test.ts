import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import sharp from 'sharp'
import { prisma } from '@server/db/prisma'

vi.mock('@server/shared/email/ses-mailer', () => ({
  SesMailer: class {
    send = vi.fn()
  },
}))

const stored = new Map<string, Uint8Array>()
vi.mock('@server/inspections/infrastructure/s3-inspection-photo-storage', () => ({
  S3InspectionPhotoStorage: class {
    async store(key: string, body: Uint8Array) {
      stored.set(key, body)
    }
    async remove(key: string) {
      stored.delete(key)
    }
    async read(key: string) {
      return stored.get(key) ?? null
    }
    async signedUrl(key: string) {
      return `https://files.test/${key}`
    }
  },
}))

vi.mock('@server/contracts/infrastructure/s3-contract-document-storage', () => ({
  S3ContractDocumentStorage: class {
    async put(key: string, body: Uint8Array) {
      stored.set(key, body)
    }
  },
}))

import {
  cleanupContractWorkflowFixture,
  createContractWorkflowFixture,
  createVerifiedContractProof,
} from '@server/contracts/tests/fixtures/workflow-database'
import { POST as sign } from '../../../contracts/[id]/parties/[partyId]/sign/route'
import { GET as list, POST as create } from '../../../contracts/[id]/inspections/route'
import { POST as addItem } from '../../[id]/items/route'
import { DELETE as removeItem } from '../../[id]/items/[itemId]/route'
import { POST as addPhoto } from '../../[id]/items/[itemId]/photos/route'
import { POST as complete } from '../../[id]/completion/route'
import { POST as acknowledge } from '../../[id]/acknowledgement/route'

let fixture: Awaited<ReturnType<typeof createContractWorkflowFixture>>
beforeEach(async () => {
  vi.stubEnv('VERCEL', '0')
  stored.clear()
  fixture = await createContractWorkflowFixture()
  await prisma.contractParty.update({
    where: { id: fixture.tenantPartyId },
    data: { userId: fixture.renterId },
  })
  await prisma.contractParty.update({
    where: { id: fixture.ownerPartyId },
    data: { userId: fixture.actorId },
  })
})
afterEach(async () => {
  vi.unstubAllEnvs()
  if (fixture) await cleanupContractWorkflowFixture(fixture.tenantId)
})

function request(token: string, path: string, method = 'GET', body?: object) {
  return new NextRequest('http://localhost/api' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      'x-forwarded-for': '198.51.100.99',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

async function uploadRequest(token: string, path: string, form: FormData) {
  const encoded = new Response(form)
  const bytes = await encoded.arrayBuffer()
  return new NextRequest('http://localhost/api' + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'content-type': encoded.headers.get('content-type') ?? '',
      'content-length': String(bytes.byteLength),
      'x-forwarded-for': '198.51.100.99',
    },
    body: bytes,
  })
}

const contractContext = () => ({ params: Promise.resolve({ id: fixture.contractId }) })

async function activate() {
  const proof = await createVerifiedContractProof(fixture.contractId, fixture.actorId)
  for (const partyId of [fixture.ownerPartyId, fixture.tenantPartyId]) {
    const response = await sign(
      new NextRequest(
        `http://localhost/api/contracts/${fixture.contractId}/parties/${partyId}/sign`,
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + fixture.ownerToken,
            'content-type': 'application/json',
            'x-forwarded-for': '198.51.100.99',
          },
          body: JSON.stringify({ documentId: proof.id }),
        },
      ),
      { params: Promise.resolve({ id: fixture.contractId, partyId }) },
    )
    expect(response.status).toBe(200)
  }
}

async function jpeg() {
  return sharp({ create: { width: 40, height: 30, channels: 3, background: '#c33' } })
    .jpeg()
    .toBuffer()
}

async function open(kind: 'ENTRY' | 'EXIT') {
  const response = await create(
    request(fixture.ownerToken, `/contracts/${fixture.contractId}/inspections`, 'POST', { kind }),
    contractContext(),
  )
  return { response, id: (await response.clone().json()).id as string }
}

const inspectionContext = (id: string) => ({ params: Promise.resolve({ id }) })
const itemContext = (id: string, itemId: string) => ({ params: Promise.resolve({ id, itemId }) })

describe('vistoria digital (integração)', () => {
  it('registra itens e fotos, conclui com laudo em PDF no contrato e colhe a ciência do locatário', async () => {
    await activate()
    const { response, id } = await open('ENTRY')
    expect(response.status).toBe(201)

    const itemResponse = await addItem(
      request(fixture.ownerToken, `/inspections/${id}/items`, 'POST', {
        room: 'Sala',
        name: 'Piso',
        condition: 'POOR',
        notes: 'Riscos no canto',
      }),
      inspectionContext(id),
    )
    expect(itemResponse.status).toBe(201)
    const item = await itemResponse.json()

    const early = await complete(
      request(fixture.ownerToken, `/inspections/${id}/completion`, 'POST'),
      inspectionContext(id),
    )
    expect(early.status).toBe(422)
    expect((await early.json()).error.code).toBe('INSPECTION_PHOTO_REQUIRED')

    const form = new FormData()
    form.set('file', new File([new Uint8Array(await jpeg())], 'piso.jpg', { type: 'image/jpeg' }))
    const photo = await addPhoto(
      await uploadRequest(fixture.ownerToken, `/inspections/${id}/items/${item.id}/photos`, form),
      itemContext(id, item.id),
    )
    expect(photo.status).toBe(201)
    expect(stored.size).toBe(1)

    const done = await complete(
      request(fixture.ownerToken, `/inspections/${id}/completion`, 'POST'),
      inspectionContext(id),
    )
    expect(done.status).toBe(200)
    const { reportDocumentId } = await done.json()
    const document = await prisma.contractDocument.findUniqueOrThrow({
      where: { id: reportDocumentId },
    })
    expect(document.name).toMatch(/^vistoria-entrada-/)
    expect(stored.size).toBe(2)
    const pdf = [...stored.values()].find(
      (body) => Buffer.from(body.subarray(0, 4)).toString() === '%PDF',
    )
    expect(pdf).toBeDefined()

    const locked = await removeItem(
      request(fixture.ownerToken, `/inspections/${id}/items/${item.id}`, 'DELETE'),
      itemContext(id, item.id),
    )
    expect(locked.status).toBe(409)

    const renterAck = await acknowledge(
      request(fixture.renterToken, `/inspections/${id}/acknowledgement`, 'POST', {
        agreed: false,
        comment: 'O piso já estava riscado antes.',
      }),
      inspectionContext(id),
    )
    expect(renterAck.status).toBe(204)
    const twice = await acknowledge(
      request(fixture.renterToken, `/inspections/${id}/acknowledgement`, 'POST', { agreed: true }),
      inspectionContext(id),
    )
    expect(twice.status).toBe(409)

    const view = await list(
      request(fixture.renterToken, `/contracts/${fixture.contractId}/inspections`),
      contractContext(),
    )
    const json = await view.json()
    expect(json.canManage).toBe(false)
    expect(json.viewerCanAcknowledge).toEqual([])
    expect(json.inspections[0]).toMatchObject({
      status: 'COMPLETED',
      pendingAcknowledgements: ['LANDLORD'],
      acknowledgements: [{ role: 'RENTER', agreed: false }],
    })
    expect(json.inspections[0].items[0].photos[0].url).toMatch(/^https:\/\/files\.test\//)
  })

  it('não deixa o locatário abrir ou editar vistorias e impede duplicar o mesmo tipo', async () => {
    await activate()
    const denied = await create(
      request(fixture.renterToken, `/contracts/${fixture.contractId}/inspections`, 'POST', {
        kind: 'ENTRY',
      }),
      contractContext(),
    )
    expect(denied.status).toBe(403)

    const first = await open('ENTRY')
    expect(first.response.status).toBe(201)
    const duplicate = await open('ENTRY')
    expect(duplicate.response.status).toBe(409)
  })
})
