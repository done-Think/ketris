import { isAgencyManager, isPropertyOwner } from '@server/auth/domain/roles'
import { ForbiddenError } from '@server/shared/errors'

import type { ChargeReadActor } from '../types/charge-read'
import type { OwnerStatementScope } from '../types/owner-statement'

export function resolveOwnerStatementScope(actor: ChargeReadActor): OwnerStatementScope {
  if (isPropertyOwner(actor.actorRole)) {
    return { userId: actor.actorId, ownedPropertiesTenantId: actor.actorTenantId }
  }

  if (isAgencyManager(actor.actorRole)) {
    return { userId: actor.actorId, ownedPropertiesTenantId: null }
  }

  throw new ForbiddenError('Apenas o proprietário do imóvel pode ver o extrato.')
}
