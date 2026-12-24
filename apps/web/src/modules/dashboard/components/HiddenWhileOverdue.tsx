'use client'

import { useSession } from 'next-auth/react'

import { isTrialRestrictedRole } from '@shared/lib/auth/trial-expired-access'

import { useTenantAccess } from '../hooks/use-tenant-access'
import type { HiddenWhileOverdueProps } from '../types/tenant-access'

export function HiddenWhileOverdue({ children }: HiddenWhileOverdueProps) {
  const { data: session } = useSession()
  const role = session?.scope === 'tenant' ? session.role : undefined
  const isRestrictedRole = isTrialRestrictedRole(role)
  const access = useTenantAccess(isRestrictedRole)

  if (!isRestrictedRole) return children
  if (access.isPending || access.data?.suspended) return null
  return children
}
