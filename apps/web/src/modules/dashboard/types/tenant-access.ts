import type { ReactNode } from 'react'

import type { components } from '@shared/types/generated/api'

export type ApiTenantAccessResponse = components['schemas']['TenantAccessResponse']

export type ApiTenantAccess = ApiTenantAccessResponse['access']

export type HiddenWhileOverdueProps = {
  children: ReactNode
}
