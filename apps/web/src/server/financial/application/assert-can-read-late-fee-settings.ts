import { isAgencyStaff } from '@server/auth/domain/roles'
import type { UserRole } from '@server/auth/domain/user.entity'
import { ForbiddenError } from '@server/shared/errors'

export function assertCanReadLateFeeSettings(role: UserRole): void {
  if (!isAgencyStaff(role)) {
    throw new ForbiddenError('Só a equipe da imobiliária consulta a multa e os juros padrão.')
  }
}
