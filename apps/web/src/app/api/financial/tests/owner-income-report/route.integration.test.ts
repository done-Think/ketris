import { PDFDocument } from 'pdf-lib'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { AesContractDataProtector } from '@server/contracts/infrastructure/aes-contract-data-protector'
import { prisma } from '@server/db/prisma'
import { buildOwnerIncomeReport } from '@server/financial/domain/owner-income-report'
import { PrismaOwnerStatementRepository } from '@server/financial/infrastructure/prisma-owner-statement.repository'
import {
  createLandlordScenario,
  createLandlordTenant,
  createLandlordUser,
  landlordRequest,
  linkLandlordAccount,
  removeLandlordTenants,
} from '@server/shared/tests/fixtures/landlord-contract'

import { GET as downloadIncomeReport } from '../../owner-statement/income-report/route'

const tenantIds: string[] = []
const repository = new PrismaOwnerStatementRepository()

type Scenario = Awaited<ReturnType<typeof createLandlordScenario>>

function download(token: string, query: string) {
  return downloadIncomeReport(
    landlordRequest(`financial/owner-statement/income-report?${query}`, token),
  )
}

const markPaid = (chargeId: string, paidAt: string) =>
  prisma.charge.update({
    where: { id: chargeId },
    data: { status: 'PAID', paidAt: new Date(paidAt), paymentMethod: 'PIX' },
  })

const markPaidLate = (chargeId: string, paidAt: string) =>
  prisma.charge.update({
    where: { id: chargeId },
    data: {
      status: 'PAID',
      paidAt: new Date(paidAt),
      paymentMethod: 'PIX',
      paidAmount: 3061.5,
      lateFeeAmount: 60,
      interestAmount: 1.5,
      paidLateFeeRate: 2,
      paidInterestRate: 1,
    },
  })

describe('GET /api/financial/owner-statement/income-report', () => {
  let s: Scenario

  beforeEach(async () => {
    s = await createLandlordScenario(tenantIds)
  })

  afterAll(async () => {
    await removeLandlordTenants(tenantIds)
    await prisma.$disconnect()
  })

  it('gives the linked owner the PDF of the year', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await markPaid(s.charge.id, '2026-10-11')

    const response = await download(s.landlord.token, 'year=2026')
    const bytes = new Uint8Array(await response.arrayBuffer())

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/pdf')
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="informe-rendimentos-2026.pdf"',
    )
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect((await PDFDocument.load(bytes)).getTitle()).toBe(
      'Informe de rendimentos de aluguel - 2026',
    )
  })

  it('reads the payments of the year with the renter shown as on the contract screen', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await markPaidLate(s.charge.id, '2026-10-11')
    const nextYear = await prisma.charge.create({
      data: {
        tenantId: s.agency.id,
        contractId: s.contract.id,
        type: 'RECEIVABLE',
        code: 'COB-NEXT-YEAR',
        amount: 3000,
        dueDate: new Date('2026-12-10'),
        status: 'PAID',
        paidAt: new Date('2027-01-02'),
      },
    })
    const renter = s.contract.parties.find((party) => party.role === 'RENTER')!
    await prisma.contractParty.update({
      where: { id: renter.id },
      data: {
        cpf: new AesContractDataProtector().encryptCpf('12345678909', {
          tenantId: s.agency.id,
          partyId: renter.id,
        }),
      },
    })

    const scope = { userId: s.landlord.id, ownedPropertiesTenantId: null }
    const report = buildOwnerIncomeReport(
      await repository.findIncomeReportSource(scope, 2026),
      2026,
    )

    expect(report.ownerName).toBe(s.landlord.name)
    expect(report.properties).toEqual([
      expect.objectContaining({
        propertyTitle: 'Apartamento da Paula',
        agencyName: 'Imobiliária Parceira',
        contracts: [
          expect.objectContaining({
            contractCode: s.contract.code,
            renters: [{ name: 'Lia', maskedDocument: '***.***.***-09' }],
            months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3061.5, 0, 0],
          }),
        ],
      }),
    ])
    expect(report.total).toBe(3061.5)
    expect(nextYear.paidAt?.getUTCFullYear()).toBe(2027)
  })

  it('leaves the contract of someone else out of the report', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await markPaid(s.charge.id, '2026-10-11')
    const otherTenant = await createLandlordTenant(tenantIds, 'INDIVIDUAL', 'Outra dona')
    const otherOwner = await createLandlordUser(otherTenant.id, 'OWNER')

    for (const userId of [otherOwner.id, s.admin.id]) {
      const source = await repository.findIncomeReportSource(
        { userId, ownedPropertiesTenantId: null },
        2026,
      )
      expect(source.contracts).toEqual([])
      expect(source.charges).toEqual([])
    }
    expect((await download(otherOwner.token, 'year=2026')).status).toBe(200)
  })

  it.each(['AGENT', 'RENTER'] as const)('refuses the %s role', async (role) => {
    const user = await createLandlordUser(s.agency.id, role)

    expect((await download(user.token, 'year=2026')).status).toBe(403)
  })

  it.each(['', 'year=26', 'year=2026&locale=fr-FR', 'year=2026&month=2026-01'])(
    'rejects the query "%s"',
    async (query) => {
      expect((await download(s.landlord.token, query)).status).toBe(400)
    },
  )
})
