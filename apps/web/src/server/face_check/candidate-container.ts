import 'server-only'

import { prisma } from '@server/db/prisma'
import { PrismaCandidateVerificationRepository } from './infrastructure/prisma-candidate-verification-repository'
import type { FaceCheckDatabase } from './types/access'
import {
  FindMyFaceCheckVerificationByTokenUseCase,
  GetFaceCheckAccessUseCase,
  GetMyFaceCheckCaptureUseCase,
  GetMyFaceCheckVerificationCountsUseCase,
  ListMyFaceCheckVerificationsUseCase,
} from './verification/application/use-cases/candidate-verifications'

export function faceCheckCandidateContainer(database: FaceCheckDatabase = prisma) {
  const verifications = new PrismaCandidateVerificationRepository(database)
  return {
    access: new GetFaceCheckAccessUseCase(verifications),
    listMyVerifications: new ListMyFaceCheckVerificationsUseCase(verifications),
    countMyVerifications: new GetMyFaceCheckVerificationCountsUseCase(verifications),
    getMyCapture: new GetMyFaceCheckCaptureUseCase(verifications),
    findMyVerificationByToken: new FindMyFaceCheckVerificationByTokenUseCase(verifications),
  }
}
