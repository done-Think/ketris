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

export class ReviewReplyExistsError extends AppError {
  constructor() {
    super('Esta avaliação já tem uma resposta.', { status: 409, code: 'REVIEW_REPLY_EXISTS' })
  }
}

export class ReviewReplyNotAllowedError extends AppError {
  constructor() {
    super('Só dá para responder comentários publicados no perfil.', {
      status: 409,
      code: 'REVIEW_REPLY_NOT_ALLOWED',
    })
  }
}

export class ReviewReplyNotFoundError extends AppError {
  constructor() {
    super('Esta avaliação ainda não tem resposta.', {
      status: 404,
      code: 'REVIEW_REPLY_NOT_FOUND',
    })
  }
}

export class ReviewReplyEditWindowClosedError extends AppError {
  constructor() {
    super('O prazo para editar esta resposta terminou.', {
      status: 409,
      code: 'REVIEW_REPLY_EDIT_WINDOW_CLOSED',
    })
  }
}

export class ReviewDisputeExistsError extends AppError {
  constructor() {
    super('Esta avaliação já foi contestada.', { status: 409, code: 'REVIEW_DISPUTE_EXISTS' })
  }
}

export class ReviewLockedByModerationError extends AppError {
  constructor() {
    super('A moderação já decidiu sobre este conteúdo e ele não pode mais ser editado.', {
      status: 409,
      code: 'REVIEW_LOCKED_BY_MODERATION',
    })
  }
}

export class ReviewNothingToModerateError extends AppError {
  constructor() {
    super('Esta ação não vale para o estado atual da avaliação.', {
      status: 409,
      code: 'REVIEW_NOTHING_TO_MODERATE',
    })
  }
}

export class ReviewModerationConflictError extends AppError {
  constructor() {
    super('Outra pessoa da moderação decidiu esta avaliação antes. Abra de novo para ver.', {
      status: 409,
      code: 'REVIEW_MODERATION_CONFLICT',
    })
  }
}

export class ReviewReportRateLimitedError extends AppError {
  constructor() {
    super('Muitas denúncias em pouco tempo. Tente de novo mais tarde.', {
      status: 429,
      code: 'REVIEW_REPORT_RATE_LIMITED',
    })
  }
}
