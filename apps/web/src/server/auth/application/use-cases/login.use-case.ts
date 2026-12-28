import type { LoginOutput } from '../../types/use-case-outputs'
import type { LoginInput } from '../../types/use-case-inputs'
import type { AppLocale } from '@/i18n/types/locale.types'
import { normalizeEmail } from '@server/shared/normalize-email'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'

import {
  InvalidCredentialsError,
  TenantSelectionRequiredError,
  TooManyLoginAttemptsError,
} from '../../domain/errors'
import { INVALID_CREDENTIAL_PASSWORD_HASH } from '../../domain/credential-timing'
import { issueAuthenticatedSession } from '../issue-authenticated-session'
import type { CodeAttemptLimiter } from '../ports/code-attempt-limiter.port'
import type { PasswordHasher } from '../ports/password-hasher.port'
import type { RefreshTokenRepository } from '../ports/refresh-token-repository.port'
import type { TokenService } from '../ports/token-service.port'
import type { UserLocaleRepository } from '../ports/user-locale-repository.port'
import type { UserRepository } from '../ports/user-repository.port'

export class LoginUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly attempts: CodeAttemptLimiter,
    private readonly locales: UserLocaleRepository,
    private readonly failures: FailureReporter,
  ) {}

  async execute(input: LoginInput): Promise<LoginOutput> {
    const email = normalizeEmail(input.email)
    const blockedFor = await this.attempts.blockedForSeconds('LOGIN', email)
    if (blockedFor > 0) throw new TooManyLoginAttemptsError(blockedFor)
    let session: LoginOutput
    try {
      session = await this.authenticate(input)
    } catch (error) {
      if (error instanceof InvalidCredentialsError)
        await this.attempts.recordFailure('LOGIN', email)
      throw error
    }
    if (input.locale) await this.saveLocale(session.user.id, input.locale)
    return session
  }

  private async saveLocale(userId: string, locale: AppLocale): Promise<void> {
    try {
      await this.locales.saveLocale(userId, locale)
    } catch (error) {
      this.failures.report({
        module: 'auth',
        operation: 'save_login_locale',
        level: 'warning',
        error,
      })
    }
  }

  private async authenticate(input: LoginInput): Promise<LoginOutput> {
    const candidates = await this.userRepository.findManyByEmail(input.email)
    if (candidates.length === 0) {
      await this.passwordHasher.compare(input.password, INVALID_CREDENTIAL_PASSWORD_HASH)
      throw new InvalidCredentialsError()
    }
    const matches = await Promise.all(
      candidates.map(async (user) => ({
        user,
        matches: await this.passwordHasher.compare(input.password, user.passwordHash),
      })),
    )
    const matchingUsers = matches.filter((entry) => entry.matches).map((entry) => entry.user)
    if (matchingUsers.length === 0) {
      throw new InvalidCredentialsError()
    }
    if (matchingUsers.length > 1 && !input.tenantId) {
      throw new TenantSelectionRequiredError(
        matchingUsers.map((user) => ({
          id: user.tenantId,
          name: user.tenantName ?? user.tenantId,
          slug: user.tenantSlug ?? user.tenantId,
        })),
      )
    }
    const user = input.tenantId
      ? matchingUsers.find((candidate) => candidate.tenantId === input.tenantId)
      : matchingUsers[0]
    if (!user) throw new InvalidCredentialsError()

    return issueAuthenticatedSession(user, this.tokenService, this.refreshTokenRepository)
  }
}
