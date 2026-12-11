import { AppError, ForbiddenError } from '@server/shared/errors'
import type { ApiErrorCode } from '@shared/types/api-error'

export class InspectionNotFoundError extends AppError {
  constructor() {
    super('Vistoria não encontrada.', { status: 404, code: 'INSPECTION_NOT_FOUND' })
  }
}

export class InspectionForbiddenError extends ForbiddenError {
  constructor(message = 'Você não pode gerenciar esta vistoria.') {
    super(message)
  }
}

export class InspectionStateError extends AppError {
  constructor(code: ApiErrorCode, message: string) {
    super(message, { status: 409, code })
  }
}

export class InspectionValidationError extends AppError {
  constructor(code: ApiErrorCode, message: string) {
    super(message, { status: 422, code })
  }
}
