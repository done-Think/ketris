import { Prisma } from '@prisma/client'

import { prisma } from '@server/db/prisma'
import { calendarMonthDateRange } from '@shared/contracts/time/time-zone-calendar'
import type { CalendarMonth } from '@shared/contracts/time/time-zone-calendar.types'

import type { ChargeRepository } from '../application/ports/charge-repository.port'
import { resolveChargeLateFeeRates } from '../domain/charge-late-fees'
import { openChargeStatuses } from '../domain/charge-status'
import { ChargeConcurrentChangeError } from '../domain/errors'
import type {
  ChargeAuditEvent,
  ChargeChanges,
  ChargeListFilters,
  ChargeListResult,
  ChargeMutationActor,
  ChargePaymentData,
  ChargeStatusCounts,
  FinancialMonthlyTotal,
  FinancialSummaryTotals,
  NewCharge,
  StoredCharge,
  StoredChargeListItem,
} from '../types/charge-entity'
import type { ChargeEditableField, ChargeStatus, StoredChargeStatus } from '../types/charge'
import type { ChargeLateFeeWaiverField } from '../types/charge-late-fees'
import type { StoredChargeReceiptFile } from '../types/charge-receipt'
import type { ChargeReadScope } from '../types/charge-read-scope'
import type {
  ChargeWithRelations,
  ReceivableMonthTotalsRow,
} from '../types/prisma-charge-repository'
import { insertCharge, recordChargeAudit } from './charge-writes'
import { readChargeSearchPage } from './charge-search-page'
import { mapRecordValues, resolveRecordValues } from '@shared/lib/utils/record'

const countedStatuses = {
  ALL: undefined,
  PENDING: 'PENDING',
  OVERDUE: 'OVERDUE',
  PAID: 'PAID',
  SCHEDULED: 'SCHEDULED',
  CANCELED: 'CANCELED',
} as const satisfies Record<keyof ChargeStatusCounts, ChargeStatus | undefined>

const receiptSelect = {
  id: true,
  fileName: true,
  contentType: true,
  sizeBytes: true,
  createdAt: true,
} as const

export const chargeInclude = {
  currentReceipt: { select: receiptSelect },
  contract: {
    include: {
      property: {
        select: {
          id: true,
          title: true,
          address: { select: { street: true, neighborhood: true, city: true } },
        },
      },
      parties: { where: { role: 'RENTER' as const }, select: { name: true, email: true } },
    },
  },
  tenant: {
    select: { lateFeeSettings: { select: { lateFeeRate: true, monthlyInterestRate: true } } },
  },
} as const

const fieldColumns: Record<ChargeEditableField, string> = {
  description: 'description',
  type: 'type',
  amount: 'amount',
  dueDate: 'dueDate',
}

export function buildPropertyAddress(
  address: { street: string; neighborhood: string; city: string } | null,
): string | null {
  if (!address) return null

  const parts = [address.street, address.neighborhood, address.city].filter(Boolean)

  return parts.length > 0 ? parts.join(', ') : null
}

export function toStoredCharge(charge: ChargeWithRelations): StoredCharge {
  const payer = charge.contract?.parties[0] ?? null
  const receipt = charge.currentReceipt

  return {
    id: charge.id,
    tenantId: charge.tenantId,
    code: charge.code,
    type: charge.type,
    storedStatus: charge.status,
    amount: charge.amount.toNumber(),
    dueDate: charge.dueDate,
    description: charge.description,
    paymentMethod: charge.paymentMethod,
    paidAt: charge.paidAt,
    paidById: charge.paidById,
    cancelledAt: charge.canceledAt,
    cancellationReason: charge.cancellationReason,
    receipt: receipt
      ? {
          id: receipt.id,
          name: receipt.fileName,
          contentType: receipt.contentType,
          size: receipt.sizeBytes,
          uploadedAt: receipt.createdAt,
        }
      : null,
    createdAt: charge.createdAt,
    updatedAt: charge.updatedAt,
    contractId: charge.contractId,
    contractCode: charge.contract?.code ?? null,
    propertyId: charge.contract?.property.id ?? null,
    propertyTitle: charge.contract?.property.title ?? null,
    propertyAddress: charge.contract
      ? buildPropertyAddress(charge.contract.property.address)
      : null,
    payerName: payer?.name ?? null,
    payerEmail: payer?.email ?? null,
    lateFeeRates: resolveChargeLateFeeRates({
      type: charge.type,
      contractRates: charge.contract
        ? {
            lateFeeRate: charge.contract.lateFeeRate?.toNumber() ?? null,
            monthlyInterestRate: charge.contract.monthlyInterestRate?.toNumber() ?? null,
          }
        : null,
      defaults: charge.tenant.lateFeeSettings
        ? {
            lateFeeRate: charge.tenant.lateFeeSettings.lateFeeRate.toNumber(),
            monthlyInterestRate: charge.tenant.lateFeeSettings.monthlyInterestRate.toNumber(),
          }
        : null,
    }),
    paidAmounts:
      charge.paidAmount &&
      charge.lateFeeAmount &&
      charge.interestAmount &&
      charge.paidLateFeeRate &&
      charge.paidInterestRate
        ? {
            paidAmount: charge.paidAmount.toNumber(),
            lateFeeAmount: charge.lateFeeAmount.toNumber(),
            interestAmount: charge.interestAmount.toNumber(),
            lateFeeRate: charge.paidLateFeeRate.toNumber(),
            monthlyInterestRate: charge.paidInterestRate.toNumber(),
          }
        : null,
    waivers: { lateFee: charge.lateFeeWaived, interest: charge.interestWaived },
  }
}

function chargeReadWhere(scope: ChargeReadScope): Prisma.ChargeWhereInput {
  if (scope.kind === 'renter') {
    return {
      type: 'RECEIVABLE',
      contract: {
        parties: {
          some: {
            role: 'RENTER',
            userId: scope.userId,
            user: { active: true, role: 'RENTER' },
          },
        },
      },
    }
  }

  if (scope.kind === 'propertyOwner') {
    return { tenantId: scope.tenantId, contract: { property: { ownerId: scope.ownerId } } }
  }

  if (scope.landlordUserId) {
    return {
      OR: [
        { tenantId: scope.tenantId },
        {
          type: 'RECEIVABLE',
          contract: {
            parties: {
              some: { role: 'LANDLORD', userId: scope.landlordUserId, user: { active: true } },
            },
          },
        },
      ],
    }
  }

  return { tenantId: scope.tenantId }
}

function statusWhere(status: ChargeStatus | undefined, today: Date): Prisma.ChargeWhereInput {
  if (!status) return {}
  if (status === 'OVERDUE')
    return { status: { in: [...openChargeStatuses] }, dueDate: { lt: today } }
  if (status === 'PENDING' || status === 'SCHEDULED') return { status, dueDate: { gte: today } }
  return { status }
}

function searchWhere(search: string | undefined): Prisma.ChargeWhereInput {
  if (!search) return {}

  return {
    OR: [
      { code: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
      { contract: { property: { title: { contains: search, mode: 'insensitive' } } } },
      {
        contract: {
          parties: {
            some: { role: 'RENTER', name: { contains: search, mode: 'insensitive' } },
          },
        },
      },
    ],
  }
}

function snapshotOf(charge: StoredCharge): Prisma.InputJsonValue {
  return {
    code: charge.code,
    type: charge.type,
    status: charge.storedStatus,
    amount: charge.amount,
    dueDate: charge.dueDate.toISOString(),
    description: charge.description,
    contractId: charge.contractId,
  }
}

async function guardedUpdate(
  tx: Prisma.TransactionClient,
  current: StoredCharge,
  data: Prisma.ChargeUncheckedUpdateManyInput,
): Promise<void> {
  const result = await tx.charge.updateMany({
    where: {
      id: current.id,
      tenantId: current.tenantId,
      status: current.storedStatus,
      updatedAt: current.updatedAt,
    },
    data,
  })
  if (result.count !== 1) throw new ChargeConcurrentChangeError()
}

export class PrismaChargeRepository implements ChargeRepository {
  async findContractSummary(tenantId: string, contractId: string): Promise<{ id: string } | null> {
    return prisma.contract.findFirst({ where: { tenantId, id: contractId }, select: { id: true } })
  }

  async create(input: NewCharge, actor: ChargeMutationActor): Promise<StoredCharge> {
    const created = await prisma.$transaction((tx) =>
      insertCharge(tx, {
        tenantId: input.tenantId,
        contractId: input.contractId,
        description: input.description,
        type: input.type,
        amount: input.amount,
        dueDate: input.dueDate,
        status: input.status,
        createdById: actor.actorId,
      }),
    )

    return this.require(input.tenantId, created.id)
  }

  async findMany(filters: ChargeListFilters): Promise<ChargeListResult<StoredChargeListItem>> {
    const page = filters.page && filters.page > 0 ? Math.floor(filters.page) : 1
    const pageSize = filters.pageSize && filters.pageSize > 0 ? Math.floor(filters.pageSize) : 10
    const base: Prisma.ChargeWhereInput[] = [
      chargeReadWhere(filters.scope),
      searchWhere(filters.search?.trim()),
      filters.type ? { type: filters.type } : {},
      filters.contractId ? { contractId: filters.contractId } : {},
      filters.dueMonth
        ? {
            dueDate: {
              gte: calendarMonthDateRange(filters.dueMonth).start,
              lt: calendarMonthDateRange(filters.dueMonth).end,
            },
          }
        : {},
    ]
    const where: Prisma.ChargeWhereInput = {
      AND: [...base, statusWhere(filters.status, filters.today)],
    }
    const countFor = (status?: ChargeStatus) =>
      prisma.charge.count({ where: { AND: [...base, statusWhere(status, filters.today)] } })

    const searchPage = filters.search?.trim()
      ? await readChargeSearchPage(filters, page, pageSize)
      : null
    const [charges, totalCount, statusCounts] = searchPage
      ? ([
          await prisma.charge.findMany({
            where: { AND: [where, { id: { in: searchPage.ids } }] },
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
            include: chargeInclude,
          }),
          searchPage.totalCount,
          mapRecordValues(countedStatuses, (_, key) => searchPage[key]),
        ] as const)
      : await Promise.all([
          prisma.charge.findMany({
            where,
            skip: (page - 1) * pageSize,
            take: pageSize,
            orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
            include: chargeInclude,
          }),
          prisma.charge.count({ where }),
          resolveRecordValues(mapRecordValues(countedStatuses, (status) => countFor(status))),
        ])

    return {
      items: charges.map((row) => {
        const charge = toStoredCharge(row)

        return {
          id: charge.id,
          tenantId: charge.tenantId,
          code: charge.code,
          type: charge.type,
          storedStatus: charge.storedStatus,
          amount: charge.amount,
          dueDate: charge.dueDate,
          description: charge.description,
          contractId: charge.contractId,
          payerName: charge.payerName,
          propertyTitle: charge.propertyTitle,
          receipt: charge.receipt,
          updatedAt: charge.updatedAt,
          paidAt: charge.paidAt,
          lateFeeRates: charge.lateFeeRates,
          paidAmounts: charge.paidAmounts,
          waivers: charge.waivers,
        }
      }),
      totalCount,
      statusCounts,
    }
  }

  async findForExport(tenantId: string, month: CalendarMonth): Promise<StoredCharge[]> {
    const range = calendarMonthDateRange(month)
    const rows = await prisma.charge.findMany({
      where: { tenantId, dueDate: { gte: range.start, lt: range.end } },
      orderBy: [{ dueDate: 'asc' }, { code: 'asc' }],
      include: chargeInclude,
    })

    return rows.map(toStoredCharge)
  }

  findById(tenantId: string, chargeId: string): Promise<StoredCharge | null> {
    return this.findReadableById({ kind: 'tenant', tenantId }, chargeId)
  }

  async findReadableById(scope: ChargeReadScope, chargeId: string): Promise<StoredCharge | null> {
    const charge = await prisma.charge.findFirst({
      where: { ...chargeReadWhere(scope), id: chargeId },
      include: chargeInclude,
    })

    return charge ? toStoredCharge(charge) : null
  }

  async hasMovement(tenantId: string, chargeId: string): Promise<boolean> {
    const [events, receipts] = await Promise.all([
      prisma.chargeAuditEvent.count({
        where: {
          tenantId,
          chargeId,
          action: { in: ['PAYMENT_REGISTERED', 'PAYMENT_REVERSED', 'CANCELLED'] },
        },
      }),
      prisma.chargeReceipt.count({ where: { tenantId, chargeId: chargeId } }),
    ])

    return events > 0 || receipts > 0
  }

  async findStatusBeforePayment(
    tenantId: string,
    chargeId: string,
  ): Promise<StoredChargeStatus | null> {
    const event = await prisma.chargeAuditEvent.findFirst({
      where: { tenantId, chargeId, action: 'PAYMENT_REGISTERED' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { fromStatus: true },
    })

    return event?.fromStatus ?? null
  }

  async update(
    current: StoredCharge,
    changes: ChargeChanges,
    changedFields: ChargeEditableField[],
    actor: ChargeMutationActor,
  ): Promise<StoredCharge> {
    await prisma.$transaction(async (tx) => {
      await guardedUpdate(tx, current, {
        ...(changedFields.includes('description')
          ? { description: changes.description ?? null }
          : {}),
        ...(changedFields.includes('type') ? { type: changes.type } : {}),
        ...(changedFields.includes('amount') ? { amount: changes.amount } : {}),
        ...(changedFields.includes('dueDate') ? { dueDate: changes.dueDate } : {}),
      })
      await recordChargeAudit(tx, {
        tenantId: current.tenantId,
        chargeId: current.id,
        chargeCode: current.code,
        actorUserId: actor.actorId,
        action: 'UPDATED',
        changedFields: changedFields.map((field) => fieldColumns[field]),
        snapshot: snapshotOf(current),
      })
    })

    return this.require(current.tenantId, current.id)
  }

  async registerPayment(
    current: StoredCharge,
    payment: ChargePaymentData,
    actor: ChargeMutationActor,
  ): Promise<StoredCharge> {
    await prisma.$transaction(async (tx) => {
      const receipt = payment.receipt
        ? await tx.chargeReceipt.create({
            data: {
              id: payment.receipt.id,
              tenantId: current.tenantId,
              chargeId: current.id,
              objectKey: payment.receipt.objectKey,
              fileName: payment.receipt.name,
              contentType: payment.receipt.contentType,
              sizeBytes: payment.receipt.size,
              sha256: payment.receipt.sha256,
              uploadedById: actor.actorId,
            },
            select: { id: true },
          })
        : null
      await guardedUpdate(tx, current, {
        status: 'PAID',
        paidAt: payment.paidAt,
        paidById: actor.actorId,
        paymentMethod: payment.paymentMethod,
        currentReceiptId: receipt?.id ?? null,
        paidAmount: payment.amounts?.paidAmount ?? null,
        lateFeeAmount: payment.amounts?.lateFeeAmount ?? null,
        interestAmount: payment.amounts?.interestAmount ?? null,
        paidLateFeeRate: payment.amounts?.lateFeeRate ?? null,
        paidInterestRate: payment.amounts?.monthlyInterestRate ?? null,
      })
      await recordChargeAudit(tx, {
        tenantId: current.tenantId,
        chargeId: current.id,
        chargeCode: current.code,
        actorUserId: actor.actorId,
        action: 'PAYMENT_REGISTERED',
        fromStatus: current.storedStatus,
        toStatus: 'PAID',
        receiptId: receipt?.id ?? null,
        snapshot: {
          paidAt: payment.paidAt.toISOString(),
          paymentMethod: payment.paymentMethod,
          ...payment.amounts,
        },
      })
    })

    return this.require(current.tenantId, current.id)
  }

  async reversePayment(
    current: StoredCharge,
    reason: string,
    restoredStatus: StoredChargeStatus,
    actor: ChargeMutationActor,
  ): Promise<StoredCharge> {
    await prisma.$transaction(async (tx) => {
      await guardedUpdate(tx, current, {
        status: restoredStatus,
        paidAt: null,
        paidById: null,
        paymentMethod: null,
        currentReceiptId: null,
        paidAmount: null,
        lateFeeAmount: null,
        interestAmount: null,
        paidLateFeeRate: null,
        paidInterestRate: null,
      })
      await recordChargeAudit(tx, {
        tenantId: current.tenantId,
        chargeId: current.id,
        chargeCode: current.code,
        actorUserId: actor.actorId,
        action: 'PAYMENT_REVERSED',
        fromStatus: 'PAID',
        toStatus: restoredStatus,
        reason,
        receiptId: current.receipt?.id ?? null,
        snapshot: {
          paidAt: current.paidAt?.toISOString() ?? null,
          paymentMethod: current.paymentMethod,
          ...current.paidAmounts,
        },
      })
    })

    return this.require(current.tenantId, current.id)
  }

  async cancel(
    current: StoredCharge,
    reason: string,
    actor: ChargeMutationActor,
  ): Promise<StoredCharge> {
    await prisma.$transaction(async (tx) => {
      await guardedUpdate(tx, current, {
        status: 'CANCELED',
        canceledAt: new Date(),
        canceledById: actor.actorId,
        cancellationReason: reason,
      })
      await recordChargeAudit(tx, {
        tenantId: current.tenantId,
        chargeId: current.id,
        chargeCode: current.code,
        actorUserId: actor.actorId,
        action: 'CANCELLED',
        fromStatus: current.storedStatus,
        toStatus: 'CANCELED',
        reason,
      })
    })

    return this.require(current.tenantId, current.id)
  }

  async waiveLateFees(
    current: StoredCharge,
    fields: ChargeLateFeeWaiverField[],
    reason: string,
    actor: ChargeMutationActor,
  ): Promise<StoredCharge> {
    await prisma.$transaction(async (tx) => {
      await guardedUpdate(tx, current, {
        ...(fields.includes('lateFee') ? { lateFeeWaived: true } : {}),
        ...(fields.includes('interest') ? { interestWaived: true } : {}),
      })
      await recordChargeAudit(tx, {
        tenantId: current.tenantId,
        chargeId: current.id,
        chargeCode: current.code,
        actorUserId: actor.actorId,
        action: 'LATE_FEES_WAIVED',
        changedFields: fields,
        reason,
      })
    })

    return this.require(current.tenantId, current.id)
  }

  async delete(current: StoredCharge, actor: ChargeMutationActor): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await recordChargeAudit(tx, {
        tenantId: current.tenantId,
        chargeId: current.id,
        chargeCode: current.code,
        actorUserId: actor.actorId,
        action: 'DELETED',
        fromStatus: current.storedStatus,
        snapshot: snapshotOf(current),
      })
      const result = await tx.charge.deleteMany({
        where: {
          id: current.id,
          tenantId: current.tenantId,
          status: current.storedStatus,
          updatedAt: current.updatedAt,
        },
      })
      if (result.count !== 1) throw new ChargeConcurrentChangeError()
    })
  }

  async listHistory(tenantId: string, chargeId: string): Promise<ChargeAuditEvent[]> {
    const rows = await prisma.chargeAuditEvent.findMany({
      where: { tenantId, chargeId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { actor: { select: { name: true } } },
    })
    const receiptIds = rows.flatMap((row) => (row.receiptId ? [row.receiptId] : []))
    const receipts = receiptIds.length
      ? await prisma.chargeReceipt.findMany({
          where: { tenantId, chargeId: chargeId, id: { in: receiptIds } },
          select: receiptSelect,
        })
      : []
    const receiptById = new Map(receipts.map((receipt) => [receipt.id, receipt]))

    return rows.map((row) => {
      const receipt = row.receiptId ? receiptById.get(row.receiptId) : undefined

      return {
        id: row.id,
        action: row.action,
        actorType: row.actorType,
        actorName: row.actor?.name ?? null,
        changedFields: row.changedFields,
        fromStatus: row.fromStatus,
        toStatus: row.toStatus,
        reason: row.reason,
        receipt: receipt
          ? {
              id: receipt.id,
              name: receipt.fileName,
              contentType: receipt.contentType,
              size: receipt.sizeBytes,
              uploadedAt: receipt.createdAt,
            }
          : null,
        createdAt: row.createdAt,
      }
    })
  }

  async findReceipt(
    scope: ChargeReadScope,
    chargeId: string,
    receiptId: string,
    includeHistory: boolean,
  ): Promise<StoredChargeReceiptFile | null> {
    const receipt = await prisma.chargeReceipt.findFirst({
      where: {
        id: receiptId,
        chargeId: chargeId,
        charge: {
          ...chargeReadWhere(scope),
          ...(includeHistory ? {} : { currentReceiptId: receiptId }),
        },
      },
    })

    return receipt
      ? {
          id: receipt.id,
          tenantId: receipt.tenantId,
          chargeId: receipt.chargeId,
          objectKey: receipt.objectKey,
          name: receipt.fileName,
          contentType: receipt.contentType,
          size: receipt.sizeBytes,
          sha256: receipt.sha256,
        }
      : null
  }

  async getSummary(
    tenantId: string,
    month: CalendarMonth,
    today: Date,
  ): Promise<FinancialSummaryTotals> {
    const openStatuses = Prisma.join([...openChargeStatuses])
    const todayDate = today.toISOString().slice(0, 10)

    const [monthRows, upcomingRows, rentedPropertiesCount, listedPropertiesCount] =
      await Promise.all([
        prisma.$queryRaw<ReceivableMonthTotalsRow[]>`
          SELECT
            date_trunc('month', "dueDate") AS "month",
            SUM("amount") AS "billed",
            COALESCE(SUM("amount") FILTER (WHERE "status"::text IN (${openStatuses})), 0) AS "open",
            COALESCE(
              SUM("amount") FILTER (
                WHERE "status"::text IN (${openStatuses}) AND "dueDate" < ${todayDate}::date
              ),
              0
            ) AS "overdue"
          FROM "charges"
          WHERE "tenantId" = ${tenantId} AND "type" = 'RECEIVABLE' AND "status" <> 'CANCELED'
          GROUP BY 1
        `,
        prisma.charge.findMany({
          where: { tenantId, type: 'RECEIVABLE', status: 'PENDING', dueDate: { gte: today } },
          orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
          take: 5,
          include: chargeInclude,
        }),
        prisma.property.count({
          where: { tenantId, purpose: { in: ['RENT', 'BOTH'] }, status: 'RENTED' },
        }),
        prisma.property.count({
          where: {
            tenantId,
            purpose: { in: ['RENT', 'BOTH'] },
            status: { in: ['PUBLISHED', 'RENTED'] },
          },
        }),
      ])

    const rowOf = (monthsOffset: number) => {
      const start = calendarMonthDateRange(month, monthsOffset).start.getTime()
      return monthRows.find((row) => row.month.getTime() === start)
    }
    const sumOf = (values: Prisma.Decimal[]) =>
      values.reduce((total, value) => total.plus(value), new Prisma.Decimal(0)).toNumber()

    const monthlyReceivable = rowOf(0)?.open.toNumber() ?? 0
    const overdueTotal = sumOf(monthRows.map((row) => row.overdue))
    const totalReceivable = sumOf(monthRows.map((row) => row.billed))
    const defaultRatePercentage = totalReceivable > 0 ? (overdueTotal / totalReceivable) * 100 : 0
    const occupancyRatePercentage =
      listedPropertiesCount > 0 ? (rentedPropertiesCount / listedPropertiesCount) * 100 : 0

    const monthlySeries: FinancialMonthlyTotal[] = Array.from({ length: 6 }, (_, index) => {
      const date = calendarMonthDateRange(month, index - 5).start
      return {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        total: rowOf(index - 5)?.billed.toNumber() ?? 0,
      }
    })

    return {
      monthlyReceivable,
      overdueTotal,
      defaultRatePercentage,
      occupancyRatePercentage,
      monthlySeries,
      upcomingDues: upcomingRows.map((row) => {
        const charge = toStoredCharge(row)

        return {
          id: charge.id,
          code: charge.code,
          description: charge.description,
          payerName: charge.payerName,
          propertyId: charge.propertyId,
          propertyTitle: charge.propertyTitle,
          dueDate: charge.dueDate,
          amount: charge.amount,
          storedStatus: charge.storedStatus,
        }
      }),
    }
  }

  private async require(tenantId: string, chargeId: string): Promise<StoredCharge> {
    const charge = await this.findById(tenantId, chargeId)
    if (!charge) throw new ChargeConcurrentChangeError()
    return charge
  }
}
