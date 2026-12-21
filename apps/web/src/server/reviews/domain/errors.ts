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
