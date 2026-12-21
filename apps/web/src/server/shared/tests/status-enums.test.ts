import type { $Enums } from '@prisma/client'
import { describe, expectTypeOf, it } from 'vitest'

import type { UserRole } from '@server/auth/domain/user.entity'
import type { ActivationPropertyStatus } from '@server/contracts/types/contract-activation'
import type { ContractStatus, SignatureStatus } from '@server/contracts/types/contract'
import type { OpportunityStatus } from '@server/crm/types/opportunity.entity.types'
import type { DashboardPropertyStatus } from '@server/dashboard/types/dashboard-overview'
import type { ChargeStatus } from '@server/financial/types/charge'
import type { PublicProfileStatus } from '@server/marketplace/types/public-profile-status'
import type { PropertyStatus } from '@server/properties/types/property'
import type { ReviewCriterion } from '@server/reviews/types/review'
import type { components } from '@shared/types/generated/api'

type Schemas = components['schemas']

describe('server status unions', () => {
  it('match the API contract', () => {
    expectTypeOf<PropertyStatus>().toEqualTypeOf<Schemas['TenantProperty']['status']>()
    expectTypeOf<ContractStatus>().toEqualTypeOf<Schemas['Contract']['status']>()
    expectTypeOf<SignatureStatus>().toEqualTypeOf<Schemas['SignatureStatus']>()
    expectTypeOf<ChargeStatus>().toEqualTypeOf<Schemas['Charge']['status']>()
    expectTypeOf<OpportunityStatus>().toEqualTypeOf<Schemas['OpportunityStatus']>()
    expectTypeOf<PublicProfileStatus>().toEqualTypeOf<Schemas['PublicAgencyProfile']['status']>()
    expectTypeOf<PublicProfileStatus>().toEqualTypeOf<Schemas['PublicBrokerProfile']['status']>()
    expectTypeOf<UserRole>().toEqualTypeOf<Schemas['AuthenticatedUserResponse']['role']>()
  })

  it('reuse the Prisma property status enum everywhere', () => {
    expectTypeOf<DashboardPropertyStatus>().toEqualTypeOf<PropertyStatus>()
    expectTypeOf<ActivationPropertyStatus>().toEqualTypeOf<PropertyStatus>()
  })

  it('keep the domain user role equal to the Prisma enum', () => {
    expectTypeOf<UserRole>().toEqualTypeOf<$Enums.UserRole>()
  })

  it('keep the review criteria equal to the Prisma enum', () => {
    expectTypeOf<ReviewCriterion>().toEqualTypeOf<$Enums.ReviewCriterion>()
  })
})
