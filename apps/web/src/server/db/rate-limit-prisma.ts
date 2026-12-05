import 'server-only'
import { PrismaClient } from '@prisma/client'
import { createPostgresAdapter } from './postgres-adapter'
import { getDatabaseUrl } from './database-url'
import { databasePoolOptions } from './connection-options'

declare global {
  var rateLimitPrisma: PrismaClient | undefined
}

export const rateLimitPrisma =
  globalThis.rateLimitPrisma ??
  new PrismaClient({
    adapter: createPostgresAdapter({
      connectionString: getDatabaseUrl({ allowPlaceholder: true }),
      ...databasePoolOptions,
      max: 1,
      connectionTimeoutMillis: 1_000,
      statement_timeout: 150,
      application_name: 'ketris-rate-limit',
    }),
    log: [],
  })

globalThis.rateLimitPrisma = rateLimitPrisma
