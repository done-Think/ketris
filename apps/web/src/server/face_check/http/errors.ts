import { AppError } from '@server/shared/errors'
import type { ApiErrorCode } from '@shared/types/api-error'

export class FaceCheckError extends AppError {
  constructor(
    code: ApiErrorCode,
    status = 400,
    readonly reason: string | null = null,
  ) {
    super(code, { status, code })
  }
}
