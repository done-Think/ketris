export type CodeAttemptScope =
  'PASSWORD_RESET' | 'SIGNUP_VERIFICATION' | 'EMAIL_CHANGE' | 'LOGIN' | 'PLATFORM_LOGIN'

export interface CodeAttemptLimiter {
  isBlocked(scope: CodeAttemptScope, email: string): Promise<boolean>
  blockedForSeconds(scope: CodeAttemptScope, email: string): Promise<number>
  recordFailure(scope: CodeAttemptScope, email: string): Promise<void>
}
