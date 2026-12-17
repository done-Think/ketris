import 'server-only'

import { CommitContractImportUseCase } from './application/use-cases/commit-contract-import.use-case'
import { CommitContactImportUseCase } from './application/use-cases/commit-contact-import.use-case'
import { CommitPropertyImportUseCase } from './application/use-cases/commit-property-import.use-case'
import { PreviewContractImportUseCase } from './application/use-cases/preview-contract-import.use-case'
import { PreviewContactImportUseCase } from './application/use-cases/preview-contact-import.use-case'
import { PreviewPropertyImportUseCase } from './application/use-cases/preview-property-import.use-case'
import { ModulesContractImportGateway } from './infrastructure/contract-import-gateway'
import { CrmContactImportGateway } from './infrastructure/crm-contact-import-gateway'
import { PrismaImportRecordRepository } from './infrastructure/prisma-import-record.repository'
import { ModulesPropertyImportGateway } from './infrastructure/property-import-gateway'

const importRecords = new PrismaImportRecordRepository()

export const dataImportContainer = {
  previewContactImportUseCase: new PreviewContactImportUseCase(),
  commitContactImportUseCase: new CommitContactImportUseCase(new CrmContactImportGateway()),
  previewPropertyImportUseCase: new PreviewPropertyImportUseCase(),
  commitPropertyImportUseCase: new CommitPropertyImportUseCase(
    importRecords,
    new ModulesPropertyImportGateway(),
  ),
  previewContractImportUseCase: new PreviewContractImportUseCase(),
  commitContractImportUseCase: new CommitContractImportUseCase(
    importRecords,
    new ModulesContractImportGateway(),
  ),
}
