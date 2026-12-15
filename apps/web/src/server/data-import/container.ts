import 'server-only'

import { PreviewContactImportUseCase } from './application/use-cases/preview-contact-import.use-case'

export const dataImportContainer = {
  previewContactImportUseCase: new PreviewContactImportUseCase(),
}
