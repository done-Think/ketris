import { Prisma } from '@prisma/client'
import { describe, expect, it } from 'vitest'

import { isRecordNotFound } from '../prisma-record-not-found'

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' })
}

describe('isRecordNotFound', () => {
  it('recognizes the error Prisma raises when no row matches the write', () => {
    expect(isRecordNotFound(prismaError('P2025'))).toBe(true)
  })

  it.each([prismaError('P2002'), new Error('P2025'), { code: 'P2025' }, null])(
    'ignores any other failure (%s)',
    (error) => {
      expect(isRecordNotFound(error)).toBe(false)
    },
  )
})
