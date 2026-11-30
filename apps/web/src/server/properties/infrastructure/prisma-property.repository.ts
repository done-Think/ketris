import { resolveMutationAuthor } from '@server/shared/persistence/mutation-author'
import { lockPropertyBrokers, replacePropertyBrokers } from './property-broker-access'
import { activePropertyBrokerWhere } from './property-broker-eligibility'
import { recordPropertyHistory } from './record-property-history'
import {
  assertCanRemovePropertyPublication,
  assertCanEditProperties,
  assertPropertyAccess,
} from '../application/authorization'
import { isAgencyManager } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'
import type { PropertyStatusMutationAction } from '../types/property-history'
import { matchingPropertyTypes } from '../domain/property-search'
import { findPropertyIdsInDisplayOrder } from './property-display-order'
import type {
  PropertyAddress as PrismaPropertyAddress,
  PropertyPurpose,
  Prisma,
  PropertyStatus as PrismaPropertyStatus,
} from '@prisma/client'

import { isPropertyNegotiationCondition } from '@shared/config/property-negotiation'
import { prisma } from '@server/db/prisma'

import type { PropertyRepository } from '../application/ports/property-repository.port'
import type {
  ActiveContractProperty,
  NewProperty,
  Property,
  PropertyPage,
  PropertyAddress,
  PropertyChanges,
  PropertyListFilters,
  PropertyMediaInput,
  PropertyStatus,
  RentedProperty,
} from '../types/property'
import type { PropertyRow, PropertyTransaction } from '../types/prisma-property-repository'

const propertyInclude = {
  tenant: { select: { name: true, accountType: true } },
  brokerAccess: {
    where: { user: activePropertyBrokerWhere() },
    select: { userId: true, user: { select: { name: true } } },
    orderBy: { userId: 'asc' as const },
  },
  owner: { select: { name: true } },
  responsible: { select: { name: true } },
  ownerContact: { select: { id: true, name: true } },
  contracts: {
    where: { status: 'ACTIVE' as const },
    select: { id: true },
    take: 1,
    orderBy: { updatedAt: 'desc' as const },
  },
  address: true,
  media: { orderBy: { position: 'asc' as const } },
}

const propertyListInclude = {
  ...propertyInclude,
  media: { ...propertyInclude.media, take: 1 },
}

async function propertyAccessScope(
  client: PropertyTransaction,
  tenantId: string,
  renterId?: string,
  landlordId?: string,
): Promise<Prisma.PropertyWhereInput> {
  if (landlordId !== undefined) {
    const leased = await client.contract.findMany({
      where: {
        status: 'ACTIVE',
        parties: { some: { role: 'LANDLORD', userId: landlordId, user: { active: true } } },
      },
      select: { tenantId: true, property: { select: { id: true, tenantId: true } } },
    })
    const leasedIds = leased
      .filter((contract) => contract.tenantId === contract.property.tenantId)
      .map((contract) => contract.property.id)
    return leasedIds.length ? { OR: [{ tenantId }, { id: { in: leasedIds } }] } : { tenantId }
  }
  if (renterId === undefined) return { tenantId }
  const contracts = await client.contract.findMany({
    where: { status: 'ACTIVE', parties: { some: { role: 'RENTER', userId: renterId } } },
    select: { tenantId: true, property: { select: { id: true, tenantId: true } } },
  })
  const propertyIds = contracts
    .filter((contract) => contract.tenantId === contract.property.tenantId)
    .map((contract) => contract.property.id)
  return { id: { in: [...new Set(propertyIds)] } }
}

function propertySearchWhere(search?: string): Prisma.PropertyWhereInput {
  if (!search) return {}
  const matchingTypes = matchingPropertyTypes(search)
  const parts = search.split(',').map((part) => part.trim())
  return {
    OR: [
      { title: { contains: search, mode: 'insensitive' } },
      { type: { in: matchingTypes } },
      {
        address: {
          is: {
            OR: [
              { street: { contains: search, mode: 'insensitive' } },
              { number: { contains: search } },
              { neighborhood: { contains: search, mode: 'insensitive' } },
              { city: { contains: search, mode: 'insensitive' } },
              ...(parts.length === 2
                ? [
                    {
                      AND: [
                        { street: { contains: parts[0], mode: 'insensitive' as const } },
                        { number: { contains: parts[1] } },
                      ],
                    },
                    {
                      AND: [
                        { neighborhood: { contains: parts[0], mode: 'insensitive' as const } },
                        { city: { contains: parts[1], mode: 'insensitive' as const } },
                      ],
                    },
                  ]
                : []),
            ],
          },
        },
      },
      { responsible: { name: { contains: search, mode: 'insensitive' } } },
    ],
  }
}

export class PrismaPropertyRepository implements PropertyRepository {
  async create(property: NewProperty, actorId?: string): Promise<Property> {
    return prisma.$transaction(async (transaction) => {
      await lockPropertyBrokers(transaction, property.tenantId, property.brokerIds)
      const authorId = await resolveMutationAuthor(transaction, property.tenantId, actorId)
      const created = await transaction.property.create({
        data: {
          tenantId: property.tenantId,
          updatedById: authorId,
          responsibleId: property.responsibleId,
          ownerId: property.ownerId ?? null,
          ownerContactId: property.ownerContactId ?? null,
          title: property.title,
          description: property.description ?? null,
          purpose: property.purpose,
          type: property.type,
          amenities: property.listing?.amenities ?? [],
          negotiationTerms: property.listing?.negotiationTerms ?? null,
          negotiationConditions: property.listing?.negotiationConditions ?? [],
          publishAfterReview: property.listing?.publishAfterReview ?? false,
          allowWhatsappContact: property.listing?.allowWhatsappContact ?? false,
          featured: property.listing?.featured ?? false,
          bedrooms: property.bedrooms ?? null,
          bathrooms: property.bathrooms ?? null,
          parkingSpots: property.parkingSpots ?? null,
          areaSqm: property.areaSqm ?? null,
          price: property.price,
          rentalPrice: property.rentalPrice ?? null,
          condoFee: property.condoFee ?? null,
          propertyTax: property.propertyTax ?? null,
          status: 'DRAFT',
          address: property.address ? { create: toAddressData(property.address) } : undefined,
          media: toMediaCreateInput(property.media),
        },
        include: propertyInclude,
      })
      await replacePropertyBrokers(
        transaction,
        property.tenantId,
        created.id,
        property.brokerIds ?? [],
      )
      const saved = await transaction.property.findUniqueOrThrow({
        where: { id: created.id, tenantId: property.tenantId },
        include: propertyInclude,
      })
      const after = mapProperty(saved)
      await recordPropertyHistory(transaction, {
        before: null,
        after,
        previous: { ownerName: null },
        next: historyReferences(saved),
        actorId: authorId,
        action: 'CREATED',
      })
      return after
    })
  }

  async listPage(filters: PropertyListFilters): Promise<PropertyPage> {
    const scope: Prisma.PropertyWhereInput = {
      AND: [
        await propertyAccessScope(prisma, filters.tenantId, filters.renterId, filters.landlordId),
      ],
      purpose: filters.purpose,
      ...(filters.responsibleId
        ? {
            OR: [
              { responsibleId: filters.responsibleId },
              {
                brokerAccess: {
                  some: {
                    tenantId: filters.tenantId,
                    userId: filters.responsibleId,
                    user: activePropertyBrokerWhere(filters.tenantId),
                  },
                },
              },
            ],
          }
        : {}),
      ownerId: filters.ownerId,
    }
    const where: Prisma.PropertyWhereInput = {
      AND: [scope, { status: filters.status }, propertySearchWhere(filters.search)],
    }
    const page = filters.page ?? 1
    const pageSize = filters.pageSize ?? 25
    const direction = filters.sortOrder ?? 'desc'
    const sortBy = filters.sortBy ?? 'updatedAt'
    const orderBy: Prisma.PropertyOrderByWithRelationInput =
      sortBy === 'title'
        ? { title: direction }
        : sortBy === 'type'
          ? { type: direction }
          : sortBy === 'status'
            ? { status: direction }
            : sortBy === 'broker'
              ? { responsible: { name: direction } }
              : { updatedAt: direction }
    const customSort = ['saleValue', 'rentalValue', 'type', 'status'].includes(sortBy)
    const findRecords = async () => {
      const orderedIds = customSort ? await findPropertyIdsInDisplayOrder(prisma, filters) : null
      const records = await prisma.property.findMany({
        where: orderedIds ? { ...where, id: { in: orderedIds } } : where,
        include: propertyListInclude,
        ...(orderedIds
          ? {}
          : {
              orderBy: [orderBy, { id: 'asc' as const }],
              skip: (page - 1) * pageSize,
              take: pageSize,
            }),
      })
      if (orderedIds) {
        const position = new Map(orderedIds.map((id, index) => [id, index]))
        records.sort((left, right) => (position.get(left.id) ?? 0) - (position.get(right.id) ?? 0))
      }
      return records
    }
    // The totals only feed the pagination and the status tabs, and the access scope above is
    // already read outside any transaction: they do not need the page's snapshot.
    const [records, total, grouped] = await Promise.all([
      findRecords(),
      prisma.property.count({ where }),
      prisma.property.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    ])
    const counts: PropertyPage['counts'] = {
      DRAFT: 0,
      PUBLISHED: 0,
      RENTED: 0,
      SOLD: 0,
      INACTIVE: 0,
    }
    for (const group of grouped) counts[group.status] = group._count._all
    return {
      properties: records.map(mapProperty),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      counts,
    }
  }

  async findByTenantAndId(
    tenantId: string,
    id: string,
    renterId?: string,
    ownerId?: string,
    landlordId?: string,
  ): Promise<Property | null> {
    const property = await prisma.property.findFirst({
      where: {
        AND: [await propertyAccessScope(prisma, tenantId, renterId, landlordId), { id, ownerId }],
      },
      include: propertyInclude,
    })
    return property ? mapProperty(property) : null
  }

  update(
    tenantId: string,
    id: string,
    changes: PropertyChanges,
    actorId?: string,
  ): Promise<Property | null> {
    return prisma.$transaction(async (transaction) => {
      await lockPropertyBrokers(transaction, tenantId, changes.brokerIds)
      await transaction.$queryRaw`SELECT id FROM properties WHERE "tenantId" = ${tenantId} AND id = ${id} FOR UPDATE`
      const existingProperty = await transaction.property.findFirst({
        where: { tenantId, id },
        include: propertyInclude,
      })

      if (!existingProperty) {
        return null
      }

      const authorId = await resolveMutationAuthor(transaction, tenantId, actorId)
      if (authorId) {
        const actor = await transaction.user.findUniqueOrThrow({
          where: { id: authorId },
          select: { role: true },
        })
        assertCanEditProperties(actor.role)
        assertPropertyAccess(mapProperty(existingProperty), authorId, actor.role)
        if (changes.brokerIds !== undefined && !isAgencyManager(actor.role))
          throw new ForbiddenError()
      }
      if (changes.brokerIds !== undefined) {
        await replacePropertyBrokers(transaction, tenantId, id, changes.brokerIds)
      }
      await transaction.property.update({
        where: { id, tenantId },
        data: {
          ...toPropertyUpdateData(changes),
          updatedById: authorId,
        },
      })

      if (changes.address !== undefined) {
        await upsertAddress(transaction, tenantId, id, changes.address)
      }

      if (changes.media !== undefined) {
        await replaceMedia(transaction, tenantId, id, changes.media)
      }

      const updatedProperty = await transaction.property.findFirst({
        where: { tenantId, id },
        include: propertyInclude,
      })

      if (!updatedProperty) return null
      const after = mapProperty(updatedProperty)
      await recordPropertyHistory(transaction, {
        before: mapProperty(existingProperty),
        after,
        previous: historyReferences(existingProperty),
        next: historyReferences(updatedProperty),
        actorId: authorId,
        action: 'UPDATED',
      })
      return after
    })
  }

  setStatus(
    tenantId: string,
    id: string,
    status: PropertyStatus,
    publishedAt: Date | null,
    actorId?: string,
    action?: PropertyStatusMutationAction,
  ): Promise<Property | null> {
    return prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM properties WHERE "tenantId" = ${tenantId} AND id = ${id} FOR UPDATE`
      const existingProperty = await transaction.property.findFirst({
        where: { tenantId, id },
        include: propertyInclude,
      })

      if (!existingProperty) {
        return null
      }

      const authorId = await resolveMutationAuthor(transaction, tenantId, actorId)
      if (authorId) {
        const actor = await transaction.user.findUniqueOrThrow({
          where: { id: authorId },
          select: { role: true },
        })
        assertCanEditProperties(actor.role)
        assertPropertyAccess(mapProperty(existingProperty), authorId, actor.role)
        if (status === 'INACTIVE' && existingProperty.status === 'PUBLISHED')
          assertCanRemovePropertyPublication(mapProperty(existingProperty), actor.role)
      }
      const property = await transaction.property.update({
        where: { id, tenantId },
        data: {
          status,
          publishedAt: publishedAt,
          updatedById: authorId,
        },
        include: propertyInclude,
      })

      const after = mapProperty(property)
      await recordPropertyHistory(transaction, {
        before: mapProperty(existingProperty),
        after,
        previous: historyReferences(existingProperty),
        next: historyReferences(property),
        actorId: authorId,
        action: action ?? (status === 'PUBLISHED' ? 'PUBLISHED' : 'STATUS_CHANGED'),
      })
      return after
    })
  }

  async findRenterContractProperty(
    renterId: string,
    propertyId: string,
  ): Promise<RentedProperty | null> {
    const contract = await prisma.contract.findFirst({
      where: {
        propertyId: propertyId,
        status: 'ACTIVE',
        parties: {
          some: {
            role: 'RENTER',
            userId: renterId,
            user: { active: true, role: 'RENTER' },
          },
        },
      },
      select: { tenantId: true, propertyId: true },
    })

    return contract ? { propertyId: contract.propertyId, tenantId: contract.tenantId } : null
  }

  async findContractProperty(
    tenantId: string,
    contractId: string,
  ): Promise<ActiveContractProperty | null> {
    const contract = await prisma.contract.findFirst({
      where: { tenantId, id: contractId },
      select: {
        id: true,
        status: true,
        property: {
          select: {
            id: true,
            purpose: true,
          },
        },
      },
    })

    if (!contract) {
      return null
    }

    return {
      contractId: contract.id,
      propertyId: contract.property.id,
      contractStatus: contract.status,
      purpose: contract.property.purpose,
    }
  }
}

function toPropertyUpdateData(changes: PropertyChanges): Prisma.PropertyUncheckedUpdateInput {
  return {
    ownerId: changes.ownerId,
    ownerContactId: changes.ownerContactId,
    title: changes.title,
    description: changes.description,
    purpose: changes.purpose,
    type: changes.type,
    amenities: changes.listing?.amenities,
    negotiationTerms: changes.listing?.negotiationTerms,
    negotiationConditions: changes.listing?.negotiationConditions,
    publishAfterReview: changes.listing?.publishAfterReview,
    allowWhatsappContact: changes.listing?.allowWhatsappContact,
    featured: changes.listing?.featured,
    bedrooms: changes.bedrooms,
    bathrooms: changes.bathrooms,
    parkingSpots: changes.parkingSpots,
    areaSqm: changes.areaSqm,
    price: changes.price,
    rentalPrice: changes.rentalPrice,
    condoFee: changes.condoFee,
    propertyTax: changes.propertyTax,
  }
}

function toAddressData(address: PropertyAddress): Prisma.PropertyAddressCreateWithoutPropertyInput {
  return {
    street: address.street,
    number: address.number,
    complement: address.complement ?? null,
    neighborhood: address.neighborhood,
    city: address.city,
    state: address.state,
    zipCode: address.zipCode,
    geocodingRetryAt: null,
    latitude: address.latitude ?? null,
    longitude: address.longitude ?? null,
  }
}

function toStoredMediaType(type?: string): 'PHOTO' | 'VIDEO' | 'FLOOR_PLAN' {
  return type === 'video' ? 'VIDEO' : type === 'floorPlan' ? 'FLOOR_PLAN' : 'PHOTO'
}

function toMediaCreateInput(media: PropertyMediaInput[] | undefined) {
  if (!media || media.length === 0) {
    return undefined
  }

  return {
    createMany: {
      data: media.map((media, index) => ({
        url: media.url,
        type: toStoredMediaType(media.type),
        position: media.position ?? index,
      })),
    },
  }
}

async function upsertAddress(
  transaction: PropertyTransaction,
  tenantId: string,
  propertyId: string,
  address: PropertyAddress,
) {
  await transaction.propertyAddress.upsert({
    where: { propertyId, tenantId },
    create: { propertyId, tenantId, ...toAddressData(address) },
    update: toAddressData(address),
  })
}

async function replaceMedia(
  transaction: PropertyTransaction,
  tenantId: string,
  propertyId: string,
  media: PropertyMediaInput[],
) {
  const existing = await transaction.propertyMedia.findMany({ where: { propertyId, tenantId } })
  const retainedIds = new Set<string>()
  const additions: Prisma.PropertyMediaCreateManyInput[] = []

  for (const [index, item] of media.entries()) {
    const retained = existing.find((row) => row.url === item.url && !retainedIds.has(row.id))
    const type = toStoredMediaType(item.type)
    const position = item.position ?? index
    if (retained) {
      retainedIds.add(retained.id)
      if (retained.type !== type || retained.position !== position) {
        await transaction.propertyMedia.update({
          where: { id: retained.id, propertyId, tenantId },
          data: { type, position },
        })
      }
    } else {
      additions.push({ propertyId, tenantId, url: item.url, type, position })
    }
  }

  await transaction.propertyMedia.deleteMany({
    where: { propertyId, tenantId, id: { notIn: [...retainedIds] } },
  })
  if (additions.length > 0) await transaction.propertyMedia.createMany({ data: additions })
}

function historyReferences(property: PropertyRow) {
  return {
    ownerName: property.owner?.name ?? null,
    brokers: property.brokerAccess.map((access) => ({
      id: access.userId,
      name: access.user?.name ?? null,
    })),
  }
}

function mapProperty(property: PropertyRow): Property {
  return {
    agencyManaged: property.tenant.accountType === 'AGENCY',
    id: property.id,
    tenantId: property.tenantId,
    agencyName: property.tenant.name,
    responsibleId: property.responsibleId,
    responsibleName: property.responsible.name,
    brokerIds: property.brokerAccess.map((access) => access.userId),
    activeContractId: property.contracts[0]?.id ?? null,
    ownerId: property.ownerId,
    ownerContactId: property.ownerContactId,
    ownerContact: property.ownerContact,
    title: property.title,
    description: property.description,
    purpose: mapPurpose(property.purpose),
    type: property.type,
    listing: {
      amenities: property.amenities,
      negotiationTerms: property.negotiationTerms,
      negotiationConditions: property.negotiationConditions.filter(isPropertyNegotiationCondition),
      publishAfterReview: property.publishAfterReview,
      allowWhatsappContact: property.allowWhatsappContact,
      featured: property.featured,
    },
    status: mapStatus(property.status),
    publishedAt: property.publishedAt,
    createdAt: property.createdAt,
    updatedAt: property.updatedAt,
    address: property.address ? mapAddress(property.address) : null,
    media: property.media.map((media) => ({
      id: media.id,
      url: media.url,
      type: media.type === 'VIDEO' ? 'video' : media.type === 'FLOOR_PLAN' ? 'floorPlan' : 'photo',
      position: media.position,
      createdAt: media.createdAt,
    })),
    values: {
      price: property.price.toNumber(),
      rentalPrice: property.rentalPrice?.toNumber() ?? null,
      condoFee: property.condoFee?.toNumber() ?? null,
      propertyTax: property.propertyTax?.toNumber() ?? null,
    },
    characteristics: {
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      parkingSpots: property.parkingSpots,
      areaSqm: property.areaSqm?.toNumber() ?? null,
    },
  }
}

function mapAddress(address: PrismaPropertyAddress): PropertyAddress {
  return {
    street: address.street,
    number: address.number,
    complement: address.complement,
    neighborhood: address.neighborhood,
    city: address.city,
    state: address.state,
    zipCode: address.zipCode,
    latitude: address.latitude?.toNumber() ?? null,
    longitude: address.longitude?.toNumber() ?? null,
  }
}

function mapPurpose(purpose: PropertyPurpose) {
  return purpose
}

function mapStatus(status: PrismaPropertyStatus): PropertyStatus {
  return status
}
