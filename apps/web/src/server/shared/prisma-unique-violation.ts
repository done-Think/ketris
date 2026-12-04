import { Prisma } from '@prisma/client'

export function uniqueViolation(error: unknown): string | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
    return null
  const metadata = error.meta
  const target = metadata?.target
  if (typeof target === 'string') return target
  if (Array.isArray(target) && target.every((field) => typeof field === 'string'))
    return target.join(',')

  const adapter = metadata?.driverAdapterError
  if (!isRecord(adapter) || !isRecord(adapter.cause)) return ''
  const constraint = adapter.cause.constraint
  if (!isRecord(constraint)) return ''
  if (typeof constraint.index === 'string') return constraint.index
  if (Array.isArray(constraint.fields))
    return constraint.fields.filter((field): field is string => typeof field === 'string').join(',')
  return ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
