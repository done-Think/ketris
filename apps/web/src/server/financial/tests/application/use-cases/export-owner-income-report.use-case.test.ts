import { describe, expect, it, vi } from 'vitest'

import { ForbiddenError } from '@server/shared/errors'

import type { OwnerIncomeReportPdfRenderer } from '../../../application/ports/owner-income-report-pdf-renderer.port'
import type { OwnerIncomeReportRepository } from '../../../application/ports/owner-income-report-repository.port'
import { ExportOwnerIncomeReportUseCase } from '../../../application/use-cases/export-owner-income-report.use-case'

const now = () => new Date('2026-12-17T19:30:00.000Z')
const actor = {
  actorId: 'user-1',
  actorTenantId: 'tenant-1',
  actorRole: 'PROPERTY_OWNER' as const,
  year: 2025,
  locale: 'es-ES' as const,
}

function setup() {
  const repository: OwnerIncomeReportRepository = {
    findIncomeReportSource: vi
      .fn()
      .mockResolvedValue({ ownerName: 'Paula', contracts: [], charges: [] }),
  }
  const renderer: OwnerIncomeReportPdfRenderer = {
    render: vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70])),
  }
  return {
    repository,
    renderer,
    useCase: new ExportOwnerIncomeReportUseCase(repository, renderer, now),
  }
}

describe('ExportOwnerIncomeReportUseCase', () => {
  it('renders the report of the asked year for the owner', async () => {
    const { repository, renderer, useCase } = setup()

    const file = await useCase.execute(actor)

    expect(repository.findIncomeReportSource).toHaveBeenCalledWith(
      { userId: 'user-1', ownedPropertiesTenantId: 'tenant-1' },
      2025,
    )
    expect(renderer.render).toHaveBeenCalledWith({
      report: {
        year: 2025,
        ownerName: 'Paula',
        properties: [],
        months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        total: 0,
        administrationFees: 0,
      },
      locale: 'es-ES',
      generatedAt: now(),
    })
    expect(file).toEqual({
      fileName: 'informe-rendimentos-2025.pdf',
      contentType: 'application/pdf',
      content: new Uint8Array([37, 80, 68, 70]),
    })
  })

  it('does not read anything for a role without access', async () => {
    const { repository, useCase } = setup()

    await expect(useCase.execute({ ...actor, actorRole: 'AGENT' })).rejects.toThrow(ForbiddenError)
    expect(repository.findIncomeReportSource).not.toHaveBeenCalled()
  })
})
