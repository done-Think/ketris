import { describe, expect, it, vi } from 'vitest'

import type { ContactImportGateway } from '@server/data-import/application/ports/contact-import-gateway.port'
import { CommitContactImportUseCase } from '@server/data-import/application/use-cases/commit-contact-import.use-case'
import { SpreadsheetImportForbiddenError } from '@server/data-import/domain/errors'
import type { ContactImportRow } from '@server/data-import/types/contact-import'
import type { UserRole } from '@server/auth/domain/user.entity'
import { ForbiddenError } from '@server/shared/errors'

const actor = { actorTenantId: 'tenant-1', actorId: 'owner-1', actorRole: 'OWNER' as UserRole }

function row(rowNumber: number, email: string): ContactImportRow {
  return { rowNumber, name: 'Ana', email, phone: null, type: 'RENTER', notes: null }
}

describe('CommitContactImportUseCase', () => {
  it('creates new contacts, keeps existing ones and reports a failed row without stopping', async () => {
    const importContact = vi
      .fn<ContactImportGateway['importContact']>()
      .mockResolvedValueOnce('created')
      .mockResolvedValueOnce('existing')
      .mockRejectedValueOnce(new ForbiddenError('Sem acesso ao CRM.'))
      .mockResolvedValueOnce('created')
    const useCase = new CommitContactImportUseCase({ importContact })

    const results = await useCase.execute({
      ...actor,
      rows: [row(2, 'a@x.test'), row(3, 'b@x.test'), row(4, 'c@x.test'), row(5, 'd@x.test')],
    })

    expect(results).toEqual([
      { rowNumber: 2, outcome: 'created', issues: [] },
      { rowNumber: 3, outcome: 'existing', issues: [] },
      {
        rowNumber: 4,
        outcome: 'failed',
        issues: [{ path: '', message: 'Sem acesso ao CRM.', code: 'FORBIDDEN' }],
      },
      { rowNumber: 5, outcome: 'created', issues: [] },
    ])
    expect(importContact).toHaveBeenCalledWith({
      ...actor,
      contact: { name: 'Ana', email: 'a@x.test', phone: null, type: 'RENTER', notes: null },
    })
  })

  it('lets an unexpected error stop the batch', async () => {
    const useCase = new CommitContactImportUseCase({
      importContact: vi.fn().mockRejectedValue(new Error('db down')),
    })

    await expect(useCase.execute({ ...actor, rows: [row(2, 'a@x.test')] })).rejects.toThrow(
      'db down',
    )
  })

  it.each(['AGENT', 'RENTER', 'PROPERTY_OWNER'] as const)(
    'refuses %s without importing anything',
    async (actorRole) => {
      const importContact = vi.fn()
      const useCase = new CommitContactImportUseCase({ importContact })

      await expect(
        useCase.execute({ ...actor, actorRole, rows: [row(2, 'a@x.test')] }),
      ).rejects.toThrow(SpreadsheetImportForbiddenError)
      expect(importContact).not.toHaveBeenCalled()
    },
  )
})
