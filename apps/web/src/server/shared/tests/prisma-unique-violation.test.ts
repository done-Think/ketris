import { Prisma } from '@prisma/client'
import { describe, expect, it } from 'vitest'
import { uniqueViolation } from '../prisma-unique-violation'

describe('unique constraint metadata', () => {
  const error = (meta: Record<string, unknown>) =>
    new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: '7',
      meta,
    })

  it.each([
    [{ target: ['tenantId', 'email'] }, 'tenantId,email'],
    [{ target: 'users_phoneKey_key' }, 'users_phoneKey_key'],
    [{ driverAdapterError: { cause: { constraint: { fields: ['dedupeKey'] } } } }, 'dedupeKey'],
    [
      { driverAdapterError: { cause: { constraint: { index: 'users_cpf_key' } } } },
      'users_cpf_key',
    ],
    [{ unrelated: 'cnpj', driverAdapterError: null }, ''],
  ])('extracts only known constraint metadata: %j', (meta, expected) => {
    expect(uniqueViolation(error(meta))).toBe(expected)
  })

  it('preserves the distinction between unknown unique constraints and other failures', () => {
    expect(uniqueViolation(error({}))).toBe('')
    expect(uniqueViolation(new Error('P2002'))).toBeNull()
    expect(
      uniqueViolation(
        new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: '7' }),
      ),
    ).toBeNull()
  })
})
