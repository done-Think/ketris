import type { Prisma } from '@prisma/client'

export type PrismaUserRecord = Prisma.UserGetPayload<{
  include: {
    tenant: {
      select: {
        status: true
        name: true
        slug: true
        accountType: true
        cnpj: true
        trialEndsAt: true
        accessUntil: true
        billingExempt: true
      }
    }
  }
}>
