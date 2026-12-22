import { PDFDocument } from 'pdf-lib'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'
import {
  createLandlordScenario,
  createLandlordTenant,
  createLandlordUser,
  landlordRequest,
  linkLandlordAccount,
  removeLandlordTenants,
} from '@server/shared/tests/fixtures/landlord-contract'

import { GET as exportOwnerStatement } from '../../owner-statement/export/route'

const tenantIds: string[] = []

type Scenario = Awaited<ReturnType<typeof createLandlordScenario>>

function download(token: string, query: string) {
  return exportOwnerStatement(landlordRequest(`financial/owner-statement/export?${query}`, token))
}

describe('GET /api/financial/owner-statement/export', () => {
  let s: Scenario

  beforeEach(async () => {
    s = await createLandlordScenario(tenantIds)
  })

  afterAll(async () => {
    await removeLandlordTenants(tenantIds)
    await prisma.$disconnect()
  })

  it('gives the linked owner the CSV of the month', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await prisma.charge.update({
      where: { id: s.charge.id },
      data: { status: 'PAID', paidAt: new Date('2026-10-11'), paymentMethod: 'PIX' },
    })

    const response = await download(s.landlord.token, 'month=2026-10&format=csv')
    const csv = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8')
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="extrato-proprietario-2026-10.csv"',
    )
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(csv.split('\r\n')[1]).toBe(
      `Apartamento da Paula;${s.contract.code};${s.charge.code};Paga;10/10/2026;11/10/2026;3000,00;0,00;3000,00`,
    )
  })

  it('gives the linked owner the PDF of the month in the asked language', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)

    const response = await download(s.landlord.token, 'month=2026-10&format=pdf&locale=es-ES')
    const bytes = new Uint8Array(await response.arrayBuffer())

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/pdf')
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="extrato-proprietario-2026-10.pdf"',
    )
    expect((await PDFDocument.load(bytes)).getTitle()).toBe(
      'Extracto del propietario - octubre de 2026',
    )
  })

  it('leaves the property of someone else out of the file', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    const otherTenant = await createLandlordTenant(tenantIds, 'INDIVIDUAL', 'Outra dona')
    const otherOwner = await createLandlordUser(otherTenant.id, 'OWNER')

    for (const token of [otherOwner.token, s.admin.token]) {
      const csv = await (await download(token, 'month=2026-10&format=csv')).text()
      expect(csv.trim().split('\r\n')).toHaveLength(1)
    }
  })

  it.each(['AGENT', 'RENTER'] as const)('refuses the %s role', async (role) => {
    const user = await createLandlordUser(s.agency.id, role)

    expect((await download(user.token, 'month=2026-10&format=csv')).status).toBe(403)
  })

  it.each(['month=2026-10', 'month=2026-10&format=xlsx', 'format=csv', 'month=2026-13&format=pdf'])(
    'rejects the query %s',
    async (query) => {
      expect((await download(s.landlord.token, query)).status).toBe(400)
    },
  )
})
