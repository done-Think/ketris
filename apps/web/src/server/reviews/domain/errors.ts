import { AppError } from '@server/shared/errors'

export class ReviewNotEligibleError extends AppError {
  constructor() {
    super('Você não pode avaliar este atendimento.', {
      status: 403,
      code: 'REVIEW_NOT_ELIGIBLE',
    })
  }
}

export class ReviewWindowClosedError extends AppError {
  constructor() {
    super('O prazo para avaliar terminou.', { status: 409, code: 'REVIEW_WINDOW_CLOSED' })
  }
}

export class ReviewEditWindowClosedError extends AppError {
  constructor() {
    super('O prazo para editar esta avaliação terminou.', {
      status: 409,
      code: 'REVIEW_EDIT_WINDOW_CLOSED',
    })
  }
}

export class ReviewInvalidScoreError extends AppError {
  constructor() {
    super('Cada nota deve ser um número inteiro de 1 a 5.', {
      status: 400,
      code: 'REVIEW_INVALID_SCORE',
    })
  }
}

export class ReviewCriteriaMismatchError extends AppError {
  constructor() {
    super('Dê uma nota para cada critério pedido, uma vez cada.', {
      status: 400,
      code: 'REVIEW_CRITERIA_MISMATCH',
    })
  }
}

export class ReviewCommentTooLongError extends AppError {
  constructor() {
    super('O comentário pode ter até 1000 caracteres.', {
      status: 400,
      code: 'REVIEW_COMMENT_TOO_LONG',
    })
  }
}

export class ReviewSourceNotFoundError extends AppError {
  constructor() {
    super('Atendimento não encontrado.', { status: 404, code: 'REVIEW_SOURCE_NOT_FOUND' })
  }
}

export class ReviewNotFoundError extends AppError {
  constructor() {
    super('Avaliação não encontrada.', { status: 404, code: 'REVIEW_NOT_FOUND' })
  }
}

export class ReviewAlreadyExistsError extends AppError {
  constructor() {
    super('Você já avaliou este atendimento.', { status: 409, code: 'REVIEW_ALREADY_EXISTS' })
  }
}

export class ReviewRateLimitedError extends AppError {
  constructor() {
    super('Muitas avaliações em pouco tempo. Tente de novo mais tarde.', {
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    })
  }
}

export class ReviewInvitationNotFoundError extends AppError {
  constructor() {
    super('Convite de avaliação não encontrado.', {
      status: 404,
      code: 'REVIEW_INVITATION_NOT_FOUND',
    })
  }
}
