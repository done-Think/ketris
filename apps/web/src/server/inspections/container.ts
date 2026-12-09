import 'server-only'

import { SharpImageSanitizer } from '@server/shared/images/sharp-image-sanitizer'
import { InspectionAccess } from './application/inspection-access'
import {
  AcknowledgeInspectionUseCase,
  AddInspectionItemUseCase,
  AddInspectionPhotoUseCase,
  CompleteInspectionUseCase,
  CreateInspectionUseCase,
  ListContractInspectionsUseCase,
  ListInspectionPhotoUrlsUseCase,
  RemoveInspectionItemUseCase,
  RemoveInspectionPhotoUseCase,
  UpdateInspectionItemUseCase,
  UpdateInspectionNotesUseCase,
} from './application/use-cases/inspection.use-cases'
import { ContractsInspectionGateway } from './infrastructure/contracts-inspection-gateway'
import { PdfLibInspectionReportRenderer } from './infrastructure/pdf-lib-inspection-report-renderer'
import { PrismaInspectionRepository } from './infrastructure/prisma-inspection.repository'
import { S3InspectionPhotoStorage } from './infrastructure/s3-inspection-photo-storage'

const repository = new PrismaInspectionRepository()
const storage = new S3InspectionPhotoStorage()
const contracts = new ContractsInspectionGateway()
const access = new InspectionAccess(repository, contracts)
const images = new SharpImageSanitizer()

export const inspectionsContainer = {
  listContractInspectionsUseCase: new ListContractInspectionsUseCase(repository, access),
  listInspectionPhotoUrlsUseCase: new ListInspectionPhotoUrlsUseCase(storage),
  createInspectionUseCase: new CreateInspectionUseCase(repository, access),
  updateInspectionNotesUseCase: new UpdateInspectionNotesUseCase(repository, access),
  addInspectionItemUseCase: new AddInspectionItemUseCase(repository, access),
  updateInspectionItemUseCase: new UpdateInspectionItemUseCase(repository, access),
  removeInspectionItemUseCase: new RemoveInspectionItemUseCase(repository, access, storage),
  addInspectionPhotoUseCase: new AddInspectionPhotoUseCase(repository, access, storage, images),
  removeInspectionPhotoUseCase: new RemoveInspectionPhotoUseCase(repository, access, storage),
  completeInspectionUseCase: new CompleteInspectionUseCase(
    repository,
    access,
    contracts,
    storage,
    new PdfLibInspectionReportRenderer(),
  ),
  acknowledgeInspectionUseCase: new AcknowledgeInspectionUseCase(repository, access),
}
