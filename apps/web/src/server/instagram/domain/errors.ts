import { AppError } from '@server/shared/errors'
import type { ApiErrorCode } from '@shared/types/api-error'

export class InstagramError extends AppError {
  constructor(
    code: ApiErrorCode,
    message = 'Não foi possível concluir a operação no Instagram.',
    status = 400,
  ) {
    super(message, { code, status })
  }
}
