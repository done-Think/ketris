import type { CurrentUserProfileValues } from '../types/current-user-profile'
import type { TenantUser } from '../types/user'

export function toCurrentUserProfileValues(user: TenantUser): CurrentUserProfileValues {
  return {
    name: user.name,
    phone: user.phone ?? '',
    email: user.email,
    creci: user.creci ?? '',
    cpf: user.cpf ?? '',
    cnpj: user.tenantCnpj ?? '',
    document: user.document ?? '',
    avatarFile: null,
  }
}
