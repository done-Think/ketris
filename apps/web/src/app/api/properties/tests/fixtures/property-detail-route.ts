import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll } from 'vitest'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'

export function setupPropertyDetailIntegration() {
  const tokenService = new JoseTokenService()
  let tenantId: string
  let otherTenantId: string
  let actorId: string
  let actorToken: string
  let otherAgentToken: string
  let adminToken: string
  let completePropertyId: string
  let incompletePropertyId: string
  let otherTenantPropertyId: string
  let ownedByActorPropertyId: string

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: { name: 'Tenant Property Detail', slug: `property-detail-${randomUUID()}` },
    })
    tenantId = tenant.id

    const otherTenant = await prisma.tenant.create({
      data: { name: 'Other Property Detail', slug: `other-property-detail-${randomUUID()}` },
    })
    otherTenantId = otherTenant.id

    const actor = await prisma.user.create({
      data: {
        tenantId,
        name: 'Corretor',
        email: `corretor-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    actorId = actor.id
    actorToken = await tokenService.sign({
      id: actor.id,
      tenantId: actor.tenantId,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      active: actor.active,
      membershipApprovedAt: actor.membershipApprovedAt,
    })

    const completeProperty = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: actor.id,
        title: 'Casa completa',
        purpose: 'SALE',
        type: 'HOUSE',
        bedrooms: 3,
        bathrooms: 2,
        parkingSpots: 2,
        areaSqm: 120,
        price: 650000,
        status: 'DRAFT',
        address: {
          create: {
            street: 'Rua das Flores',
            number: '42',
            neighborhood: 'Mercês',
            city: 'Curitiba',
            state: 'PR',
            zipCode: '80510000',
          },
        },
        media: {
          create: [
            { url: 'https://cdn.ketris.dev/complete/photo.jpg', type: 'PHOTO', position: 0 },
          ],
        },
      },
    })
    completePropertyId = completeProperty.id

    const incompleteProperty = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: actor.id,
        title: 'Sem mídia',
        purpose: 'RENT',
        type: 'STUDIO',
        price: 1800,
        status: 'DRAFT',
      },
    })
    incompletePropertyId = incompleteProperty.id

    const otherActor = await prisma.user.create({
      data: {
        tenantId: otherTenantId,
        name: 'Outro Corretor',
        email: `outro-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    const otherProperty = await prisma.property.create({
      data: {
        tenantId: otherTenantId,
        responsibleId: otherActor.id,
        title: 'Imóvel de outro tenant',
        purpose: 'RENT',
        type: 'APARTMENT',
        price: 2000,
        status: 'DRAFT',
      },
    })
    otherTenantPropertyId = otherProperty.id

    const otherAgentSameTenant = await prisma.user.create({
      data: {
        tenantId,
        name: 'Outro Corretor da Mesma Imobiliária',
        email: `outro-corretor-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'AGENT',
      },
    })
    otherAgentToken = await tokenService.sign({
      id: otherAgentSameTenant.id,
      tenantId: otherAgentSameTenant.tenantId,
      name: otherAgentSameTenant.name,
      email: otherAgentSameTenant.email,
      role: otherAgentSameTenant.role,
      active: otherAgentSameTenant.active,
      membershipApprovedAt: otherAgentSameTenant.membershipApprovedAt,
    })

    const admin = await prisma.user.create({
      data: {
        tenantId,
        name: 'Admin da Imobiliária',
        email: `admin-imobiliaria-${randomUUID()}@ketris.dev`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
      },
    })
    adminToken = await tokenService.sign({
      id: admin.id,
      tenantId: admin.tenantId,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      active: admin.active,
      membershipApprovedAt: admin.membershipApprovedAt,
    })

    const ownedByActorProperty = await prisma.property.create({
      data: {
        tenantId,
        responsibleId: actor.id,
        title: 'Casa do corretor dono',
        purpose: 'SALE',
        type: 'HOUSE',
        price: 500000,
        status: 'DRAFT',
        address: {
          create: {
            street: 'Rua do Dono',
            number: '10',
            neighborhood: 'Centro',
            city: 'Curitiba',
            state: 'PR',
            zipCode: '80010000',
          },
        },
        media: {
          create: [{ url: 'https://cdn.ketris.dev/owned/photo.jpg', type: 'PHOTO', position: 0 }],
        },
      },
    })
    ownedByActorPropertyId = ownedByActorProperty.id
  })

  afterAll(async () => {
    if (tenantId) {
      await prisma.tenant.delete({ where: { id: tenantId } })
    }
    if (otherTenantId) {
      await prisma.tenant.delete({ where: { id: otherTenantId } })
    }
    await prisma.$disconnect()
  })

  return {
    get fixture() {
      return {
        tenantId,
        otherTenantId,
        actorId,
        actorToken,
        otherAgentToken,
        adminToken,
        completePropertyId,
        incompletePropertyId,
        otherTenantPropertyId,
        ownedByActorPropertyId,
      }
    },
  }
}
