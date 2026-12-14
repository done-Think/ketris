import { assertCanImportSpreadsheets } from '../../domain/import-access'
import type { ImportCommitInput, ImportCommitResult } from '../../types/import-result'
import type { PropertyImportRow } from '../../types/property-import'
import { commitImportRows } from '../commit-import-rows'
import { importOnce } from '../import-once'
import type { ImportRecordRepository } from '../ports/import-record-repository.port'
import type { PropertyImportGateway } from '../ports/property-import-gateway.port'

export class CommitPropertyImportUseCase {
  constructor(
    private readonly records: ImportRecordRepository,
    private readonly properties: PropertyImportGateway,
  ) {}

  async execute(input: ImportCommitInput<PropertyImportRow>): Promise<ImportCommitResult[]> {
    assertCanImportSpreadsheets(input.actorRole)
    return commitImportRows(input.rows, ({ rowNumber: _rowNumber, ...property }) =>
      importOnce(
        this.records,
        {
          tenantId: input.actorTenantId,
          kind: 'PROPERTY',
          externalKey: property.code,
          createdById: input.actorId,
        },
        () =>
          this.properties.importProperty({
            actorTenantId: input.actorTenantId,
            actorId: input.actorId,
            actorRole: input.actorRole,
            property,
          }),
      ),
    )
  }
}
