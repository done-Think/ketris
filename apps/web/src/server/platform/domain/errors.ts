import { AppError } from '@server/shared/errors'

import type { PlanUsageUnit } from '../types/platform-plan'

export class InvalidPlatformCredentialsError extends AppError {
  constructor() {
    super('E-mail ou senha inválidos.', { status: 401, code: 'INVALID_PLATFORM_CREDENTIALS' })
  }
}

export class TooManyPlatformLoginAttemptsError extends AppError {
  constructor(readonly retryAfter: number) {
    super('Muitas tentativas de login. Aguarde antes de tentar novamente.', {
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    })
  }
}

export class InvalidPlatformRefreshTokenError extends AppError {
  constructor() {
    super('Refresh token inválido, expirado ou revogado.', {
      status: 401,
      code: 'INVALID_PLATFORM_REFRESH_TOKEN',
    })
  }
}

export class PlatformAdminEmailAlreadyInUseError extends AppError {
  constructor() {
    super('Este e-mail já está em uso por outro platform admin.', {
      status: 409,
      code: 'PLATFORM_ADMIN_EMAIL_ALREADY_IN_USE',
    })
  }
}

export class PlatformAdminNotFoundError extends AppError {
  constructor() {
    super('Platform admin não encontrado.', { status: 404, code: 'PLATFORM_ADMIN_NOT_FOUND' })
  }
}

export class CannotDeactivateSelfError extends AppError {
  constructor() {
    super('Você não pode desativar sua própria conta.', {
      status: 400,
      code: 'CANNOT_DEACTIVATE_SELF',
    })
  }
}

export class LastPlatformAdminError extends AppError {
  constructor() {
    super('A plataforma precisa manter ao menos um administrador ativo.', {
      status: 409,
      code: 'LAST_PLATFORM_ADMIN',
    })
  }
}

export class TenantSlugAlreadyInUseError extends AppError {
  constructor() {
    super('Já existe um tenant com este slug.', {
      status: 409,
      code: 'TENANT_SLUG_ALREADY_IN_USE',
    })
  }
}

export class TenantNotFoundError extends AppError {
  constructor() {
    super('Tenant não encontrado.', { status: 404, code: 'TENANT_NOT_FOUND' })
  }
}

export class PlatformInvoiceNotFoundError extends AppError {
  constructor() {
    super('Fatura não encontrada.', { status: 404, code: 'PLATFORM_INVOICE_NOT_FOUND' })
  }
}

export class PlatformInvoiceAlreadyPaidError extends AppError {
  constructor() {
    super('Esta fatura já foi paga.', { status: 409, code: 'PLATFORM_INVOICE_ALREADY_PAID' })
  }
}

export class PlatformPlanNotFoundError extends AppError {
  constructor() {
    super('Plano não encontrado.', { status: 404, code: 'PLATFORM_PLAN_NOT_FOUND' })
  }
}

export class TenantAccountChangedConcurrentlyError extends AppError {
  constructor() {
    super('A situação deste tenant foi alterada por outra pessoa. Recarregue e tente novamente.', {
      status: 409,
      code: 'TENANT_ACCOUNT_CHANGED_CONCURRENTLY',
    })
  }
}

export class SystemTenantProtectedError extends AppError {
  constructor() {
    super('Este tenant é do sistema e não pode ser alterado por esta ação.', {
      status: 409,
      code: 'SYSTEM_TENANT_PROTECTED',
    })
  }
}

const planLimitMessages: Record<PlanUsageUnit, string> = {
  PROPERTIES: 'A conta atingiu o limite de imóveis do plano.',
  BROKERS: 'A conta atingiu o limite de corretores do plano.',
}

export class PlanLimitReachedError extends AppError {
  constructor(readonly usageUnit: PlanUsageUnit) {
    super(planLimitMessages[usageUnit], { status: 409, code: 'PLAN_LIMIT_REACHED' })
  }
}

export class TrialExpiredError extends AppError {
  constructor() {
    super('O teste grátis terminou. Ative o plano para continuar.', {
      status: 409,
      code: 'TRIAL_EXPIRED',
    })
  }
}
