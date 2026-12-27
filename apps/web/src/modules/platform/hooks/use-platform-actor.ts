import { useSession } from 'next-auth/react'
import { useMemo } from 'react'

import { isReviewModeratorRole } from '@shared/contracts/platform/review-moderators'

/** Platform sessions have no tenant: the scope is (user, platform role), as separate segments. */
export type PlatformActorKey = readonly [userId: string | null, platformRole: string | null]

export function usePlatformActor() {
  const { data: session } = useSession()
  const role = session?.scope === 'platform' ? session.platformRole : undefined
  const userId = session?.user?.id ?? null
  const key = useMemo<PlatformActorKey>(() => [userId, role ?? null], [userId, role])

  return {
    key,
    enabled: Boolean(session?.accessToken) && session?.scope === 'platform',
    canManage: role === 'ADMIN',
    canReadBilling: role === 'ADMIN' || role === 'ADMIN_AGENT',
    canModerateReviews: isReviewModeratorRole(role),
  }
}
