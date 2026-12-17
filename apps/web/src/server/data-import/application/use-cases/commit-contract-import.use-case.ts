import { assertCanImportSpreadsheets } from '../../domain/import-access'
import { ImportPropertyNotFoundError } from '../../domain/errors'
import type { ContractImportRow } from '../../types/contract-import'
import type { ImportCommitInput, ImportCommitResult } from '../../types/import-result'
import { commitImportRows } from '../commit-import-rows'
import { importOnce } from '../import-once'
import type { ContractImportGateway } from '../ports/contract-import-gateway.port'
import type { ImportRecordRepository } from '../ports/import-record-repository.port'

export class CommitContractImportUseCase {
  constructor(
    private readonly records: ImportRecordRepository,
    private readonly contracts: ContractImportGateway,
  ) {}

  async execute(input: ImportCommitInput<ContractImportRow>): Promise<ImportCommitResult[]> {
    assertCanImportSpreadsheets(input.actorRole)
    return commitImportRows(input.rows, ({ rowNumber: _rowNumber, ...contract }) =>
      importOnce(
        this.records,
        {
          tenantId: input.actorTenantId,
          kind: 'CONTRACT',
          externalKey: contract.code,
          createdById: input.actorId,
        },
        async () => {
          const propertyId = await this.records.findEntityId(
            input.actorTenantId,
            'PROPERTY',
            contract.propertyCode,
          )
          if (!propertyId) throw new ImportPropertyNotFoundError()
          return this.contracts.importContract({
            actorTenantId: input.actorTenantId,
            actorId: input.actorId,
            actorRole: input.actorRole,
            propertyId,
            contract,
          })
        },
      ),
    )
  }
}
