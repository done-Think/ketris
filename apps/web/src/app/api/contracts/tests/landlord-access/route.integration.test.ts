import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@server/db/prisma'
import {
  createLandlordScenario,
  createLandlordTenant,
  createLandlordUser,
  landlordRequest,
  linkLandlordAccount,
  removeLandlordTenants,
  routeContext,
} from '@server/shared/tests/fixtures/landlord-contract'
import { GET as listContracts } from '../../route'
import { GET as readContract } from '../../[id]/route'
import { GET as readHistory } from '../../[id]/history/route'
import { POST as closeContract } from '../../[id]/close/route'

const tenantIds: string[] = []

describe('The property owner linked as Landlord reads the agency contract', () => {
  let s: Awaited<ReturnType<typeof createLandlordScenario>>

  beforeEach(async () => {
    s = await createLandlordScenario(tenantIds)
  })

  afterAll(async () => {
    await removeLandlordTenants(tenantIds)
    await prisma.$disconnect()
  })

  async function reads(token: string) {
    const contract = await readContract(
      landlordRequest(`contracts/${s.contract.id}`, token),
      routeContext(s.contract.id),
    )
    const history = await readHistory(
      landlordRequest(`contracts/${s.contract.id}/history`, token),
      routeContext(s.contract.id),
    )
    const list = await (await listContracts(landlordRequest('contracts', token))).json()
    return { contract: contract.status, history: history.status, listed: list.items.length }
  }

  it('the owner does not see the contract before the link', async () => {
    expect(await reads(s.landlord.token)).toEqual({ contract: 404, history: 404, listed: 0 })
  })

  it('after the link the owner lists and opens the contract with the agency name, without being able to edit', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    expect(await reads(s.landlord.token)).toEqual({ contract: 200, history: 200, listed: 1 })
    const list = await (await listContracts(landlordRequest('contracts', s.landlord.token))).json()
    expect(list.items).toMatchObject([
      {
        id: s.contract.id,
        tenantId: s.agency.id,
        agencyName: 'Imobiliária Parceira',
        canEdit: false,
      },
    ])
    const detail = await (
      await readContract(
        landlordRequest(`contracts/${s.contract.id}`, s.landlord.token),
        routeContext(s.contract.id),
      )
    ).json()
    expect(detail.contract).toMatchObject({
      tenantId: s.agency.id,
      agencyName: 'Imobiliária Parceira',
    })
  })

  it('the linked owner does not close the agency contract', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    expect(
      (
        await closeContract(
          landlordRequest(`contracts/${s.contract.id}/close`, s.landlord.token, { reason: 'fim' }),
          routeContext(s.contract.id),
        )
      ).status,
    ).toBe(404)
    expect((await prisma.contract.findUniqueOrThrow({ where: { id: s.contract.id } })).status).toBe(
      'ACTIVE',
    )
  })

  it('another owner account still does not see the contract', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    const other = await createLandlordUser(
      (await createLandlordTenant(tenantIds, 'INDIVIDUAL', 'Outra pessoa')).id,
      'OWNER',
    )
    expect(await reads(other.token)).toEqual({ contract: 404, history: 404, listed: 0 })
  })

  it('the agency still sees the contract as before', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    const list = await (await listContracts(landlordRequest('contracts', s.admin.token))).json()
    expect(list.items).toMatchObject([
      { id: s.contract.id, canEdit: false, agencyName: 'Imobiliária Parceira' },
    ])
  })
})
