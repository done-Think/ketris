import 'server-only'
import { randomUUID } from 'node:crypto'

import { InitContractDocumentUploadUseCase } from './application/use-cases/init-contract-document-upload.use-case'
import { ConfirmContractDocumentUploadUseCase } from './application/use-cases/confirm-contract-document-upload.use-case'
import { GenerateContractDocumentUseCase } from './application/use-cases/generate-contract-document.use-case'
import { PdfLibContractRenderer } from './infrastructure/pdf-lib-contract-renderer'
import { PrismaContractLateFeeDefaults } from './infrastructure/prisma-contract-late-fee-defaults'
import { DownloadContractDocumentUseCase } from './application/use-cases/download-contract-document.use-case'
import { PrismaContractDocumentRepository } from './infrastructure/prisma-contract-document.repository'
import { S3ContractDocumentStorage } from './infrastructure/s3-contract-document-storage'
import { JoseContractUploadTickets } from './infrastructure/jose-contract-upload-tickets'
import type { Prisma } from '@prisma/client'
import { PrismaContractPartyLinkTransaction } from './infrastructure/prisma-contract-party-link-transaction'
import { notificationEvents } from '@server/notifications/public/notify'
import { CreateContractFromOpportunityUseCase } from './application/use-cases/create-contract-from-opportunity.use-case'
import { GetContractUseCase } from './application/use-cases/get-contract.use-case'
import { ListContractsUseCase } from './application/use-cases/list-contracts.use-case'
import { LinkContractPartyUserUseCase } from './application/use-cases/link-contract-party-user.use-case'
import { SignContractPartyUseCase } from './application/use-cases/sign-contract-party.use-case'
import { PrismaContractRepository } from './infrastructure/prisma-contract.repository'
import { AesContractDataProtector } from './infrastructure/aes-contract-data-protector'
import { PrismaContractOpportunityCatalog } from './infrastructure/prisma-contract-opportunity-catalog'
import { PrismaContractWorkflowRepository } from './infrastructure/prisma-contract-workflow.repository'
import { EditContractUseCase } from './application/use-cases/edit-contract.use-case'
import { AdjustContractRentUseCase } from './application/use-cases/adjust-contract-rent.use-case'
import { SesMailer } from '@server/shared/email/ses-mailer'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'
import { TransitionContractUseCase } from './application/use-cases/transition-contract.use-case'
import { ListContractHistoryUseCase } from './application/use-cases/list-contract-history.use-case'
import {
  AmendContractUseCase,
  ListContractVersionsUseCase,
  RenewContractUseCase,
  TerminateContractUseCase,
} from './application/use-cases/contract-lifecycle.use-cases'
import { RunContractLifecycleJobsUseCase } from './application/use-cases/run-contract-lifecycle-jobs.use-case'
import {
  AttachContractPdfUseCase,
  GetContractInspectionContextUseCase,
} from './application/use-cases/contract-inspection-gateway.use-cases'
import { ListContractOpportunitiesUseCase } from './application/use-cases/list-contract-opportunities.use-case'
import { ImportActiveContractUseCase } from './application/use-cases/import-active-contract.use-case'
import { reviewsContainer } from '@server/reviews/public/reviews-container'
import { ContractReviewSource } from './application/contract-review-source'
import type { ContractReviews } from './application/ports/contract-reviews.port'
import { GetContractReviewUseCase } from './application/use-cases/get-contract-review.use-case'
import { ListContractReviewPromptsUseCase } from './application/use-cases/list-contract-review-prompts.use-case'
import { NotifyContractReviewPeriodsUseCase } from './application/use-cases/notify-contract-review-periods.use-case'
import { RateContractUseCase } from './application/use-cases/rate-contract.use-case'
import { UpdateContractReviewUseCase } from './application/use-cases/update-contract-review.use-case'
import { PrismaContractReviewRepository } from './infrastructure/prisma-contract-review.repository'
import { PrismaImportedContractRepository } from './infrastructure/prisma-imported-contract.repository'

const contractRepository = new PrismaContractRepository(new AesContractDataProtector())
const contractReviewRepository = new PrismaContractReviewRepository()
const contractReviewSources = [new ContractReviewSource(contractRepository)]
const findContractReview = reviewsContainer.getSourceReviewUseCase(contractReviewSources)
const createContractReview = reviewsContainer.createReviewUseCase(contractReviewSources)
const contractReviews: ContractReviews = {
  find: (actor, contractId) =>
    findContractReview.execute({ actor, source: { type: 'CONTRACT', id: contractId } }),
  create: ({ contractId, ...review }) =>
    createContractReview.execute({ ...review, source: { type: 'CONTRACT', id: contractId } }),
  update: (change) => reviewsContainer.updateReviewUseCase.execute(change),
}
const workflowRepository = new PrismaContractWorkflowRepository(new AesContractDataProtector())

const documentRepository = new PrismaContractDocumentRepository()
const documentStorage = new S3ContractDocumentStorage()
const uploadTickets = new JoseContractUploadTickets()

const contractEvents = {
  readyToSign: (contractId: string, actorId: string | null) =>
    notificationEvents.contractChanged(contractId, 'CONTRACT_READY_TO_SIGN', actorId),
  activated: (contractId: string, actorId: string | null) =>
    notificationEvents.contractChanged(contractId, 'CONTRACT_ACTIVATED', actorId),
}

export const contractsContainer = {
  initContractDocumentUploadUseCase: new InitContractDocumentUploadUseCase(
    documentRepository,
    documentStorage,
    uploadTickets,
    { generate: randomUUID },
  ),
  confirmContractDocumentUploadUseCase: new ConfirmContractDocumentUploadUseCase(
    documentRepository,
    documentStorage,
    uploadTickets,
  ),
  generateContractDocumentUseCase: new GenerateContractDocumentUseCase(
    contractRepository,
    documentRepository,
    documentStorage,
    new PdfLibContractRenderer(),
    { generate: randomUUID },
    new PrismaContractLateFeeDefaults(),
  ),
  downloadContractDocumentUseCase: new DownloadContractDocumentUseCase(
    documentRepository,
    documentStorage,
  ),
  editContractUseCase: new EditContractUseCase(workflowRepository),
  transitionContractUseCase: new TransitionContractUseCase(workflowRepository),
  adjustContractRentUseCase: new AdjustContractRentUseCase(
    workflowRepository,
    new SesMailer(),
    failureReporter,
  ),
  getContractInspectionContextUseCase: new GetContractInspectionContextUseCase(contractRepository),
  attachContractPdfUseCase: new AttachContractPdfUseCase(
    contractRepository,
    documentRepository,
    documentStorage,
    { generate: randomUUID },
  ),
  renewContractUseCase: new RenewContractUseCase(workflowRepository),
  amendContractUseCase: new AmendContractUseCase(workflowRepository),
  terminateContractUseCase: new TerminateContractUseCase(workflowRepository),
  listContractVersionsUseCase: new ListContractVersionsUseCase(workflowRepository),
  runContractLifecycleJobsUseCase: new RunContractLifecycleJobsUseCase(
    workflowRepository,
    { expiring: (contractId, days) => notificationEvents.contractExpiring(contractId, days) },
    failureReporter,
    new NotifyContractReviewPeriodsUseCase(
      contractReviewRepository,
      { reviewOpen: (notice) => notificationEvents.contractReviewOpen(notice) },
      failureReporter,
    ),
  ),
  getContractReviewUseCase: new GetContractReviewUseCase(contractRepository, contractReviews),
  rateContractUseCase: new RateContractUseCase(contractRepository, contractReviews),
  updateContractReviewUseCase: new UpdateContractReviewUseCase(contractRepository, contractReviews),
  listContractReviewPromptsUseCase: new ListContractReviewPromptsUseCase(
    contractRepository,
    contractReviewRepository,
    contractReviews,
  ),
  listContractHistoryUseCase: new ListContractHistoryUseCase(workflowRepository),
  createContractPartyLinkUseCase: (tx: Prisma.TransactionClient) =>
    new LinkContractPartyUserUseCase(new PrismaContractPartyLinkTransaction(tx)),
  listContractOpportunitiesUseCase: new ListContractOpportunitiesUseCase(
    new PrismaContractOpportunityCatalog(),
  ),
  createContractFromOpportunityUseCase: new CreateContractFromOpportunityUseCase(
    contractRepository,
    contractEvents,
  ),
  importActiveContractUseCase: new ImportActiveContractUseCase(
    new PrismaImportedContractRepository(new AesContractDataProtector()),
  ),
  listContractsUseCase: new ListContractsUseCase(contractRepository),
  getContractUseCase: new GetContractUseCase(contractRepository),
  signContractPartyUseCase: new SignContractPartyUseCase(contractRepository, contractEvents),
  linkContractPartyUserUseCase: new LinkContractPartyUserUseCase(
    new PrismaContractPartyLinkTransaction(),
  ),
}
