import { isAgencyManager } from '@server/auth/domain/roles'
import type { UserRole } from '@server/auth/domain/user.entity'
import { SpreadsheetImportForbiddenError } from './errors'

export function assertCanImportSpreadsheets(actorRole: UserRole): void {
  if (!isAgencyManager(actorRole)) throw new SpreadsheetImportForbiddenError()
}
