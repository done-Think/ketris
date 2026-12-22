import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import type { OwnerStatementPdfRenderer } from '../../../application/ports/owner-statement-pdf-renderer.port'
import type { OwnerStatementRepository } from '../../../application/ports/owner-statement-repository.port'
import { ExportOwnerStatementUseCase } from '../../../application/use-cases/export-owner-statement.use-case'

const now = () => new Date('2026-12-17T19:30:00.000Z')
const december = { year: 2026, month: 11 }
const actor = {
  actorId: 'user-1',
  actorTenantId: 'tenant-1',
  actorRole: 'OWNER' as const,
  month: december,
  locale: 'pt-BR' as const,
}

function setup() {
  const repository: OwnerStatementRepository = {
    findStatementSource: vi.fn().mockResolvedValue({ contracts: [], charges: [] }),
  }
  const renderer: OwnerStatementPdfRenderer = {
    render: vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70])),
  }
  return {
    repository,
    renderer,
    useCase: new ExportOwnerStatementUseCase(repository, renderer, now),
  }
}

describe('ExportOwnerStatementUseCase', () => {
  it('returns the CSV of the asked month for the linked owner', async () => {
    const { repository, renderer, useCase } = setup()

    const file = await useCase.execute({ ...actor, format: 'csv' })

    expect(repository.findStatementSource).toHaveBeenCalledWith(
      { userId: 'user-1', ownedPropertiesTenantId: null },
      december,
    )
    expect(file.fileName).toBe('extrato-proprietario-2026-12.csv')
    expect(file.contentType).toBe('text/csv; charset=utf-8')
    expect(file.content).toContain('Imóvel;Contrato;Cobrança')
    expect(renderer.render).not.toHaveBeenCalled()
  })

  it('renders the PDF with the built statement, the locale and the time of the export', async () => {
    const { renderer, useCase } = setup()

    const file = await useCase.execute({ ...actor, locale: 'en-US', format: 'pdf' })

    expect(renderer.render).toHaveBeenCalledWith({
      statement: {
        month: december,
        properties: [],
        totals: { rent: 0, lateFees: 0, received: 0, open: 0 },
      },
      locale: 'en-US',
      generatedAt: now(),
    })
    expect(file).toEqual({
      fileName: 'extrato-proprietario-2026-12.pdf',
      contentType: 'application/pdf',
      content: new Uint8Array([37, 80, 68, 70]),
    })
  })

  it('does not read anything for a role without access', async () => {
    const { repository, useCase } = setup()

    await expect(useCase.execute({ ...actor, actorRole: 'RENTER', format: 'csv' })).rejects.toThrow(
      ForbiddenError,
    )
    expect(repository.findStatementSource).not.toHaveBeenCalled()
  })
})
