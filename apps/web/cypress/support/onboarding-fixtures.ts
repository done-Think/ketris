import type { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

import { getDatabaseUrl } from '../../src/server/db/database-url'
import type { OnboardingFixtureInput, OnboardingFixtureResult } from '../types/onboarding-fixtures'

const slugPrefix = 'onboarding-e2e-'

function isolated() {
  if (
    process.env.KETRIS_E2E_ISOLATED_DB !== '1' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(getDatabaseUrl()).hostname)
  )
    throw new Error('Onboarding E2E exige banco local isolado.')
}

export async function seedOnboardingFixtures(
  prisma: PrismaClient,
  { suffix, password }: OnboardingFixtureInput,
): Promise<OnboardingFixtureResult> {
  isolated()
  if (!/^[a-z0-9-]+$/.test(suffix)) throw new Error('Identificador inválido.')
  const tenant = await prisma.tenant.create({
    data: { name: 'Imobiliária Nova E2E', slug: slugPrefix + suffix, accountType: 'AGENCY' },
  })
  const ownerEmail = 'owner-' + suffix + '@onboarding.example.test'
  await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: 'Gestora Nova',
      email: ownerEmail,
      passwordHash: await bcrypt.hash(password, 10),
      role: 'OWNER',
    },
  })

  return { tenantId: tenant.id, ownerEmail }
}

export async function cleanupOnboardingFixtures(
  prisma: PrismaClient,
  tenantId: string,
): Promise<null> {
  isolated()
  await prisma.tenant.deleteMany({ where: { id: tenantId, slug: { startsWith: slugPrefix } } })

  return null
}
