import { Prisma, type MaintenanceProvider as MaintenanceProviderRow } from '@prisma/client'
import { prisma } from '@server/db/prisma'
import { ConflictError } from '@server/shared/errors'
import { normalizeEmail } from '@server/shared/normalize-email'
import { createHash } from 'node:crypto'
import type { MaintenanceProviderRepository } from '../application/ports/maintenance-provider-repository.port'
import {
  MaintenanceProviderAlreadyExistsError,
  MaintenanceProviderInactiveError,
  MaintenanceProviderNotFoundError,
} from '../domain/errors'
import type {
  MaintenanceProviderChanges,
  MaintenanceProviderFilters,
  MaintenanceProviderRecord,
} from '../types/maintenance-provider'
import type { MaintenanceActor, MaintenanceProvider } from '../types/maintenance-ticket'
import { recordMaintenanceProviderAudit } from './record-maintenance-provider-audit'

export function maintenanceProviderFingerprint(
  provider: Pick<MaintenanceProvider, 'name' | 'phone' | 'email'>,
) {
  return createHash('sha256')
    .update(
      [
        provider.name.replace(/\s+/g, ' ').trim().toLowerCase(),
        (provider.phone ?? '').replace(/[^0-9]/g, ''),
        normalizeEmail(provider.email ?? ''),
      ].join('\u001f'),
    )
    .digest('hex')
}

export function toMaintenanceProvider(row: MaintenanceProviderRow): MaintenanceProviderRecord {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    notes: row.notes,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function resolveMaintenanceProvider(
  db: Prisma.TransactionClient,
  actor: MaintenanceActor,
  tenantId: string,
  provider: MaintenanceProvider,
): Promise<MaintenanceProviderRecord> {
  if (provider.id) {
    await db.$queryRaw`SELECT id FROM maintenance_providers WHERE id = ${provider.id} AND "tenantId" = ${tenantId} FOR UPDATE`
    const row = await db.maintenanceProvider.findFirst({ where: { id: provider.id, tenantId } })
    if (!row) throw new MaintenanceProviderNotFoundError()
    if (!row.active) throw new MaintenanceProviderInactiveError()
    return toMaintenanceProvider(row)
  }
  const fingerprint = maintenanceProviderFingerprint(provider)
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`maintenance-provider:${tenantId}:${fingerprint}`}, 0))`
  await db.$queryRaw`SELECT id FROM maintenance_providers WHERE "tenantId" = ${tenantId} AND fingerprint = ${fingerprint} FOR UPDATE`
  const current = await db.maintenanceProvider.findUnique({
    where: { tenantId_fingerprint: { tenantId, fingerprint } },
  })
  if (current) {
    if (!current.active) throw new MaintenanceProviderInactiveError()
    return toMaintenanceProvider(current)
  }
  const row = await db.maintenanceProvider.create({
    data: {
      tenantId,
      fingerprint,
      name: provider.name,
      phone: provider.phone ?? null,
      email: provider.email ?? null,
      notes: provider.notes ?? null,
      createdById: actor.actorId,
      updatedById: actor.actorId,
    },
  })
  await recordMaintenanceProviderAudit(db, actor, row.id, tenantId, 'CREATED', [])
  return toMaintenanceProvider(row)
}

function providerWhere(
  tenantId: string,
  filters: MaintenanceProviderFilters,
): Prisma.MaintenanceProviderWhereInput {
  return {
    tenantId,
    ...(filters.includeInactive ? {} : { active: true }),
    ...(filters.search?.trim()
      ? {
          OR: ['name', 'phone', 'email'].map((field) => ({
            [field]: { contains: filters.search!.trim(), mode: 'insensitive' },
          })),
        }
      : {}),
  }
}

export class PrismaMaintenanceProviderRepository implements MaintenanceProviderRepository {
  async list(tenantId: string, filters: MaintenanceProviderFilters) {
    const where = providerWhere(tenantId, filters)
    const pageSize = filters.pageSize ?? 5
    return prisma.$transaction(
      async (tx) => {
        const totalCount = await tx.maintenanceProvider.count({ where })
        const page = Math.min(filters.page ?? 1, Math.max(1, Math.ceil(totalCount / pageSize)))
        const rows = await tx.maintenanceProvider.findMany({
          where,
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        })
        return { items: rows.map(toMaintenanceProvider), totalCount, page, pageSize }
      },
      { isolationLevel: 'RepeatableRead' },
    )
  }

  listCandidates(tenantId: string, filters: MaintenanceProviderFilters) {
    return prisma.maintenanceProvider.findMany({
      where: providerWhere(tenantId, filters),
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })
  }

  async findMany(tenantId: string, ids: readonly string[]) {
    const rows = await prisma.maintenanceProvider.findMany({
      where: { tenantId, id: { in: [...ids] } },
    })
    return rows.map(toMaintenanceProvider)
  }

  async find(tenantId: string, id: string) {
    const row = await prisma.maintenanceProvider.findFirst({ where: { id, tenantId } })
    return row ? toMaintenanceProvider(row) : null
  }

  create(actor: MaintenanceActor, tenantId: string, provider: MaintenanceProvider) {
    return prisma.$transaction((tx) => resolveMaintenanceProvider(tx, actor, tenantId, provider))
  }

  async update(actor: MaintenanceActor, providerId: string, changes: MaintenanceProviderChanges) {
    try {
      return await prisma.$transaction(async (tx) => {
        const current = await tx.maintenanceProvider.findFirst({
          where: { id: providerId, tenantId: actor.actorTenantId },
        })
        if (!current) throw new MaintenanceProviderNotFoundError()
        const value = {
          name: changes.name ?? current.name,
          phone: changes.phone === undefined ? current.phone : changes.phone,
          email: changes.email === undefined ? current.email : changes.email,
          notes: changes.notes === undefined ? current.notes : changes.notes,
        }
        const updated = await tx.maintenanceProvider.update({
          where: { id: providerId, tenantId: actor.actorTenantId, updatedAt: current.updatedAt },
          data: {
            name: value.name,
            phone: value.phone,
            email: value.email,
            notes: value.notes,
            active: changes.active,
            fingerprint: maintenanceProviderFingerprint(value),
            updatedById: actor.actorId,
            updatedAt: new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1)),
          },
        })
        const previous = toMaintenanceProvider(current)
        const next = toMaintenanceProvider(updated)
        const fields = ['name', 'phone', 'email', 'notes', 'active'] as const
        const changed = fields.filter((field) => previous[field] !== next[field])
        await recordMaintenanceProviderAudit(
          tx,
          actor,
          updated.id,
          actor.actorTenantId,
          changes.active === false
            ? 'INACTIVATED'
            : changes.active === true && !current.active
              ? 'REACTIVATED'
              : 'UPDATED',
          changed,
        )
        return next
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new MaintenanceProviderAlreadyExistsError()
        if (error.code === 'P2025')
          throw new ConflictError('O prestador foi alterado. Atualize a tela e tente novamente.')
      }
      throw error
    }
  }
}
