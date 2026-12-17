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
import { GET as listProperties } from '../../route'
import { GET as readProperty, PATCH as editProperty } from '../../[id]/route'

const tenantIds: string[] = []
const ids = (items: { id: string }[]) => items.map((item) => item.id).sort()

describe('property owner linked as landlord of a property rented by the agency', () => {
  let s: Awaited<ReturnType<typeof createLandlordScenario>>

  beforeEach(async () => {
    s = await createLandlordScenario(tenantIds)
  })

  afterAll(async () => {
    await removeLandlordTenants(tenantIds)
    await prisma.$disconnect()
  })

  const list = async (token: string) =>
    (await (await listProperties(landlordRequest('properties', token))).json()).properties
  const read = async (token: string) =>
    (
      await readProperty(
        landlordRequest(`properties/${s.property.id}`, token),
        routeContext(s.property.id),
      )
    ).status

  it('shows the owner only the properties of their own account before the link', async () => {
    expect(ids(await list(s.landlord.token))).toEqual([s.ownProperty.id])
    expect(await read(s.landlord.token)).toBe(404)
  })

  it('shows the owner the rented property with the agency name after the link', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    const properties = await list(s.landlord.token)
    expect(ids(properties)).toEqual([s.ownProperty.id, s.property.id].sort())
    expect(properties.find((item: { id: string }) => item.id === s.property.id)).toMatchObject({
      tenantId: s.agency.id,
      agencyName: 'Imobiliária Parceira',
    })
    expect(await read(s.landlord.token)).toBe(200)
  })

  it('does not let the linked owner edit the agency property', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    expect(
      (
        await editProperty(
          landlordRequest(
            `properties/${s.property.id}`,
            s.landlord.token,
            { title: 'Outro' },
            'PATCH',
          ),
          routeContext(s.property.id),
        )
      ).status,
    ).toBe(404)
    expect((await prisma.property.findUniqueOrThrow({ where: { id: s.property.id } })).title).toBe(
      'Apartamento da Paula',
    )
  })

  it('hides the property from another owner account', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    const other = await createLandlordUser(
      (await createLandlordTenant(tenantIds, 'INDIVIDUAL', 'Outra pessoa')).id,
      'OWNER',
    )
    expect(await list(other.token)).toEqual([])
    expect(await read(other.token)).toBe(404)
  })

  it('removes the property from the owner list once the contract ends', async () => {
    await linkLandlordAccount(s.party.id, s.landlord.id)
    await prisma.contract.update({ where: { id: s.contract.id }, data: { status: 'CLOSED' } })
    expect(ids(await list(s.landlord.token))).toEqual([s.ownProperty.id])
    expect(await read(s.landlord.token)).toBe(404)
  })
})
