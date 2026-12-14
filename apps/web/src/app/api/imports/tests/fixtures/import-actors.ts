import { randomUUID } from 'node:crypto'

import type { UserRole } from '@prisma/client'

import { JoseTokenService } from '@server/auth/infrastructure/jose-token.service'
import { prisma } from '@server/db/prisma'
import { createMultipartRequest } from '@server/shared/tests/fixtures/multipart-request'

const tokenService = new JoseTokenService()

export async function createImportTenant(label: string) {
  return prisma.tenant.create({ data: { name: label, slug: `import-${randomUUID()}` } })
}

export async function createImportActor(tenantId: string, role: UserRole) {
  const user = await prisma.user.create({
    data: {
      tenantId,
      name: `Import ${role}`,
      email: `import-${role.toLowerCase()}-${randomUUID()}@example.test`,
      passwordHash: 'unused',
      role,
      membershipApprovedAt: new Date(),
    },
  })
  const token = await tokenService.sign({
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    membershipApprovedAt: user.membershipApprovedAt,
  })
  return { user, token }
}

export function spreadsheetRequest(
  url: string,
  csv: string | Uint8Array<ArrayBuffer>,
  token?: string,
) {
  const form = new FormData()
  form.set('file', new File([csv], 'planilha.csv', { type: 'text/csv' }))
  return createMultipartRequest(url, form, token ? { authorization: `Bearer ${token}` } : {})
}
