import { randomUUID } from 'node:crypto'

import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { prisma } from '@server/db/prisma'

import { PrismaTenantAccessPaymentRepository } from '../../infrastructure/prisma-tenant-access-payment.repository'

const paidAt = new Date('2027-03-15T15:00:00.000Z')
const newPayment = () => `pay_${randomUUID()}`

describe('PrismaTenantAccessPaymentRepository (integration)', () => {
  const repository = new PrismaTenantAccessPaymentRepository()
  const tenantIds: string[] = []
  let tenantId: string

  const createTenant = async (status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELED') => {
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Conta',
        slug: `access-payment-repository-${randomUUID()}`,
        accountType: 'BROKER',
        status,
        trialEndsAt: null,
      },
    })
    tenantIds.push(tenant.id)
    return tenant.id
  }

  const createPending = async (id = tenantId) => {
    const gatewayPaymentId = newPayment()
    await repository.create({
      gatewayPaymentId,
      tenantId: id,
      gatewayCustomerId: 'cus_1',
      value: 99.9,
    })
    return gatewayPaymentId
  }

  beforeEach(async () => {
    tenantId = await createTenant('TRIAL')
  })

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } })
    await prisma.$disconnect()
  })

  it('creates and finds the pending payment', async () => {
    const gatewayPaymentId = await createPending()

    const pending = await repository.findPending(tenantId)

    expect(pending).toMatchObject({
      gatewayPaymentId,
      tenantId,
      gatewayCustomerId: 'cus_1',
      value: 99.9,
      status: 'PENDING',
    })
    expect(pending?.createdAt).toBeInstanceOf(Date)
    expect(await repository.findByGatewayPaymentId(gatewayPaymentId)).toMatchObject({ tenantId })
    expect(await repository.findCustomerId(tenantId)).toBe('cus_1')
  })

  it('a second pending payment for the same tenant is reported as already pending', async () => {
    const first = await createPending()

    const second = await repository.create({
      gatewayPaymentId: newPayment(),
      tenantId,
      gatewayCustomerId: 'cus_1',
      value: 99.9,
    })

    expect(second).toBe('ALREADY_PENDING')
    expect(await repository.findPending(tenantId)).toMatchObject({ gatewayPaymentId: first })
  })

  it('create reports a new payment as created', async () => {
    expect(
      await repository.create({
        gatewayPaymentId: newPayment(),
        tenantId,
        gatewayCustomerId: 'cus_1',
        value: 99.9,
      }),
    ).toBe('CREATED')
  })

  it('create still throws for a repeated gateway payment id', async () => {
    const gatewayPaymentId = await createPending()
    await repository.cancel(gatewayPaymentId)

    await expect(
      repository.create({ gatewayPaymentId, tenantId, gatewayCustomerId: 'cus_1', value: 99.9 }),
    ).rejects.toThrow()
  })

  it('cancel moves it to CANCELED and findPending returns null', async () => {
    const gatewayPaymentId = await createPending()

    await repository.cancel(gatewayPaymentId)

    expect(await repository.findPending(tenantId)).toBeNull()
    expect(await repository.findByGatewayPaymentId(gatewayPaymentId)).toMatchObject({
      status: 'CANCELED',
    })
  })

  it('markPaid extends access and activates a trial tenant', async () => {
    const gatewayPaymentId = await createPending()

    const period = await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: 'PIX' })

    expect(period).toEqual({
      accessUntil: new Date('2027-04-15T00:00:00.000Z'),
      accessAnchorDay: 15,
    })
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.status).toBe('ACTIVE')
    expect(tenant.accessUntil).toEqual(new Date('2027-04-15T00:00:00.000Z'))
    expect(tenant.accessAnchorDay).toBe(15)
    const payment = await prisma.tenantAccessPayment.findUniqueOrThrow({
      where: { gatewayPaymentId },
    })
    expect(payment).toMatchObject({ status: 'PAID', paymentMethod: 'PIX', paidAt })
    expect(payment.accessUntil).toEqual(new Date('2027-04-15T00:00:00.000Z'))
  })

  it('markPaid is idempotent', async () => {
    const gatewayPaymentId = await createPending()
    await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: 'PIX' })

    const second = await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: 'PIX' })

    expect(second).toBeNull()
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.accessUntil).toEqual(new Date('2027-04-15T00:00:00.000Z'))
  })

  it.each(['SUSPENDED', 'CANCELED'] as const)('markPaid keeps %s', async (status) => {
    const id = await createTenant(status)
    const gatewayPaymentId = await createPending(id)

    const period = await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: null })

    expect(period).not.toBeNull()
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id } })
    expect(tenant.status).toBe(status)
    expect(tenant.accessUntil).toEqual(new Date('2027-04-15T00:00:00.000Z'))
  })

  it('markPaid returns null for a canceled payment', async () => {
    const gatewayPaymentId = await createPending()
    await repository.cancel(gatewayPaymentId)

    expect(await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: 'PIX' })).toBeNull()
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } })
    expect(tenant.accessUntil).toBeNull()
  })

  const createOwner = async (
    data: { email?: string; cpf?: string | null; cnpj?: string | null } = {},
    id = tenantId,
  ) => {
    await prisma.user.create({
      data: {
        tenantId: id,
        name: 'Dono',
        email: data.email ?? `owner-${randomUUID()}@access-payment.test`,
        passwordHash: 'hash-fake',
        role: 'OWNER',
        cpf: data.cpf ?? null,
        cnpj: data.cnpj ?? null,
      },
    })
  }

  it('findPayer returns the owner email and the tenant CNPJ first, digits only', async () => {
    await prisma.tenant.update({ where: { id: tenantId }, data: { cnpj: '11.222.333/0001-81' } })
    await createOwner({
      email: 'dono@conta.test',
      cpf: '529.982.247-25',
      cnpj: '45.997.418/0001-53',
    })

    expect(await repository.findPayer(tenantId)).toEqual({
      name: 'Conta',
      email: 'dono@conta.test',
      cpfCnpj: '11222333000181',
    })
  })

  it('findPayer falls back to the owner CNPJ and then to the owner CPF', async () => {
    await createOwner({ cpf: '529.982.247-25', cnpj: '45.997.418/0001-53' })
    const cpfOnly = await createTenant('TRIAL')
    await createOwner({ cpf: '529.982.247-25' }, cpfOnly)

    expect(await repository.findPayer(tenantId)).toMatchObject({ cpfCnpj: '45997418000153' })
    expect(await repository.findPayer(cpfOnly)).toMatchObject({ cpfCnpj: '52998224725' })
  })

  it('findPayer returns a null document when nobody has one', async () => {
    await createOwner()

    expect(await repository.findPayer(tenantId)).toMatchObject({ cpfCnpj: null })
  })

  it('findPayer returns a null email when the owner has none', async () => {
    await createOwner({ email: '', cpf: '529.982.247-25' })

    expect(await repository.findPayer(tenantId)).toEqual({
      name: 'Conta',
      email: null,
      cpfCnpj: '52998224725',
    })
  })

  it('findPayer returns null without a tenant or an owner', async () => {
    expect(await repository.findPayer(randomUUID())).toBeNull()
    expect(await repository.findPayer(tenantId)).toBeNull()
  })

  it('markPaid records the TRIAL to ACTIVE change once', async () => {
    const gatewayPaymentId = await createPending()

    await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: 'PIX' })
    await repository.markPaid({ gatewayPaymentId, paidAt, paymentMethod: 'PIX' })

    expect(await prisma.tenantStatusChange.findMany({ where: { tenantId } })).toEqual([
      expect.objectContaining({ fromStatus: 'TRIAL', toStatus: 'ACTIVE', changedAt: paidAt }),
    ])
  })
})
