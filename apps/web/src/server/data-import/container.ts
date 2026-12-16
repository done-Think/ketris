import 'server-only'

import { CommitContactImportUseCase } from './application/use-cases/commit-contact-import.use-case'
import { PreviewContactImportUseCase } from './application/use-cases/preview-contact-import.use-case'
import { PreviewPropertyImportUseCase } from './application/use-cases/preview-property-import.use-case'
import { CrmContactImportGateway } from './infrastructure/crm-contact-import-gateway'

export const dataImportContainer = {
  previewContactImportUseCase: new PreviewContactImportUseCase(),
  commitContactImportUseCase: new CommitContactImportUseCase(new CrmContactImportGateway()),
  previewPropertyImportUseCase: new PreviewPropertyImportUseCase(),
}
