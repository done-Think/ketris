import 'server-only'

import { PrismaClient } from '@prisma/client'

import { getDatabaseUrl } from './database-url'
import { createPostgresAdapter } from './postgres-adapter'
import { databasePoolOptions } from './connection-options'

declare global {
  var prisma: PrismaClient | undefined
}

export const prisma =
  globalThis.prisma ??
  new PrismaClient({
    adapter: createPostgresAdapter({
      connectionString: getDatabaseUrl({ allowPlaceholder: true }),
      ...databasePoolOptions,
    }),
    transactionOptions: { maxWait: 10_000, timeout: 10_000 },
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

globalThis.prisma = prisma
