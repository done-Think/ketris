import { describe, expect, it } from 'vitest'

import type { TenantUser } from '../../types/user'
import { toCurrentUserProfileValues } from '../../utils/current-user-profile-values'

describe('toCurrentUserProfileValues', () => {
  it('fills the form from the user, with empty text for the missing data', () => {
    const user = {
      name: 'Maria Souza',
      email: 'maria@example.test',
      phone: null,
      creci: null,
      cpf: null,
      document: null,
      tenantCnpj: '11222333000181',
    } as TenantUser
    expect(toCurrentUserProfileValues(user)).toEqual({
      name: 'Maria Souza',
      phone: '',
      email: 'maria@example.test',
      creci: '',
      cpf: '',
      cnpj: '11222333000181',
      document: '',
      avatarFile: null,
    })
  })
})
